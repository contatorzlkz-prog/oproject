/* RONIN Character Sprite Runtime
 * Derived from the supplied 96x96 character module without changing its pixel art.
 * Exposes pre-baked frame canvases for the game runtime; no preview controls or DOM listeners.
 */
(function (global) {
  'use strict';
    const PAL = {
      EMPTY: 0,
      OUTLINE: 1,       // #06080e - Crisp dark pixel outline

      // Bluish-Black (Kimono base & deep folds)
      BB_DARK: 2,       // #0c101c
      BB_MID: 3,        // #13192b
      BB_LIGHT: 4,      // #1b243b

      // Navy Blue (Layered haori / tunic / scabbard highlights)
      NV_DARK: 5,       // #1e2d4a
      NV_MID: 6,        // #273b61
      NV_LIGHT: 7,      // #344e7d
      NV_HIGH: 8,       // #46669e

      // Charcoal Gray (Menpo mask, kyahan leg wraps, iron plates)
      CH_DARK: 9,       // #262b36
      CH_MID: 10,       // #373e4d
      CH_LIGHT: 11,     // #4c5569
      CH_HIGH: 12,      // #68738c

      // Aged Straw Beige (Asymmetric Kasa hat & waraji sandals)
      ST_DEEP: 13,      // #59472e
      ST_DARK: 14,      // #7d6644
      ST_MID: 15,       // #a3875b
      ST_LIGHT: 16,     // #c7aa7b
      ST_HIGH: 17,      // #e0c79b

      // Dark Red (Obi sash, trailing cloth ribbons, tsuka hilt wrap)
      RD_DARK: 18,      // #3d0c11
      RD_MID: 19,       // #69141d
      RD_LIGHT: 20,     // #941e2a
      RD_HIGH: 21,      // #bd2b3a

      // Aged Bronze (Sode shoulder armor, kote bracers, katana tsuba)
      BZ_DARK: 22,      // #4a3119
      BZ_MID: 23,       // #734e29
      BZ_LIGHT: 24,     // #9e6e3c
      BZ_HIGH: 25,      // #c79256

      // Forged Steel & Skin
      SL_DARK: 26,      // #8a9ab0
      SL_MID: 27,       // #b8c7db
      SL_HIGH: 28,      // #edf4fc
      SK_DARK: 29,      // #8c6954
      SK_LIGHT: 30,     // #b58c72

      // Electric Cyan (Reserved strictly for Lightning Attacks 1 & 2)
      EL_DEEP: 31,      // #006680
      EL_MID: 32,       // #00b8d4
      EL_BRIGHT: 33,    // #00f0ff
      EL_CORE: 34,      // #a6faff
      EL_WHITE: 35      // #ffffff
    };

    const PALETTE_HEX = [
      null,
      '#06080e', // 1 OUTLINE
      '#0c101c', // 2 BB_DARK
      '#13192b', // 3 BB_MID
      '#1b243b', // 4 BB_LIGHT
      '#1e2d4a', // 5 NV_DARK
      '#273b61', // 6 NV_MID
      '#344e7d', // 7 NV_LIGHT
      '#46669e', // 8 NV_HIGH
      '#262b36', // 9 CH_DARK
      '#373e4d', // 10 CH_MID
      '#4c5569', // 11 CH_LIGHT
      '#68738c', // 12 CH_HIGH
      '#59472e', // 13 ST_DEEP
      '#7d6644', // 14 ST_DARK
      '#a3875b', // 15 ST_MID
      '#c7aa7b', // 16 ST_LIGHT
      '#e0c79b', // 17 ST_HIGH
      '#3d0c11', // 18 RD_DARK
      '#69141d', // 19 RD_MID
      '#941e2a', // 20 RD_LIGHT
      '#bd2b3a', // 21 RD_HIGH
      '#4a3119', // 22 BZ_DARK
      '#734e29', // 23 BZ_MID
      '#9e6e3c', // 24 BZ_LIGHT
      '#c79256', // 25 BZ_HIGH
      '#8a9ab0', // 26 SL_DARK
      '#b8c7db', // 27 SL_MID
      '#edf4fc', // 28 SL_HIGH
      '#8c6954', // 29 SK_DARK
      '#b58c72', // 30 SK_LIGHT
      '#006680', // 31 EL_DEEP
      '#00b8d4', // 32 EL_MID
      '#00f0ff', // 33 EL_BRIGHT
      '#a6faff', // 34 EL_CORE
      '#ffffff'  // 35 EL_WHITE
    ];

    // Pre-parse RGBA tuples for ultra-fast ImageData blitting
    const PALETTE_RGBA = PALETTE_HEX.map(hex => {
      if (!hex) return [0, 0, 0, 0];
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
    });


    const SPRITE_SIZE = 96;

    class PixelBuffer96 {
      constructor() {
        this.w = SPRITE_SIZE;
        this.h = SPRITE_SIZE;
        this.color = new Uint8Array(this.w * this.h);
        this.z = new Int16Array(this.w * this.h);
        this.z.fill(-1000);
      }

      // Plot a single pixel with Z-depth ordering
      px(x, y, col, z = 0) {
        const ix = Math.round(x);
        const iy = Math.round(y);
        if (ix < 1 || ix >= this.w - 1 || iy < 1 || iy >= this.h - 1) return;
        const idx = iy * this.w + ix;
        if (z >= this.z[idx]) {
          this.color[idx] = col;
          this.z[idx] = z;
        }
      }

      // Fill a crisp pixel-art block
      rect(x, y, w, h, col, z = 0) {
        const x0 = Math.round(x);
        const y0 = Math.round(y);
        for (let dy = 0; dy < h; dy++) {
          for (let dx = 0; dx < w; dx++) {
            this.px(x0 + dx, y0 + dy, col, z);
          }
        }
      }

      // Sculpted pixel-art ellipse/cluster with top-left directional lighting
      cluster(cx, cy, rx, ry, cDark, cMid, cLight, z = 0) {
        const x0 = Math.floor(cx - rx);
        const x1 = Math.ceil(cx + rx);
        const y0 = Math.floor(cy - ry);
        const y1 = Math.ceil(cy + ry);
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const nx = (x - cx) / (rx || 1);
            const ny = (y - cy) / (ry || 1);
            const d2 = nx * nx + ny * ny;
            if (d2 <= 1.0) {
              // Top-left directional lighting calculation
              const lightDot = -nx * 0.65 - ny * 0.75;
              let col = cMid;
              if (lightDot > 0.35 && d2 < 0.85) col = cLight;
              else if (lightDot < -0.25 || d2 > 0.78) col = cDark;
              this.px(x, y, col, z);
            }
          }
        }
      }

      // Thick pixel-art limb/segment between two points with shaded thickness
      limb(x1, y1, x2, y2, rStart, rEnd, cDark, cMid, cLight, z = 0) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const steps = Math.max(Math.abs(dx), Math.abs(dy), 1) * 2;
        const perpX = -dy / (Math.hypot(dx, dy) || 1);
        const perpY = dx / (Math.hypot(dx, dy) || 1);
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const x = x1 + dx * t;
          const y = y1 + dy * t;
          const r = rStart + (rEnd - rStart) * t;
          const ir = Math.ceil(r);
          for (let oy = -ir; oy <= ir; oy++) {
            for (let ox = -ir; ox <= ir; ox++) {
              if (ox * ox + oy * oy <= r * r + 0.15) {
                // Determine cross-sectional lighting (top-left light source)
                const side = ox * perpX + oy * perpY;
                const topBias = -ox * 0.5 - oy * 0.8;
                let col = cMid;
                if (topBias > r * 0.35) col = cLight;
                else if (topBias < -r * 0.25 || Math.abs(side) > r * 0.78) col = cDark;
                this.px(x + ox, y + oy, col, z);
              }
            }
          }
        }
      }

      // Draw a filled polygon defined by pixel vertices with directional shading
      poly(pts, cDark, cMid, cLight, z = 0) {
        let minX = this.w, maxX = 0, minY = this.h, maxY = 0;
        let cx = 0, cy = 0;
        for (const p of pts) {
          if (p[0] < minX) minX = p[0];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] < minY) minY = p[1];
          if (p[1] > maxY) maxY = p[1];
          cx += p[0];
          cy += p[1];
        }
        cx /= pts.length;
        cy /= pts.length;
        minX = Math.floor(minX);
        maxX = Math.ceil(maxX);
        minY = Math.floor(minY);
        maxY = Math.ceil(maxY);

        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            // Point-in-polygon raycast
            let inside = false;
            for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
              const xi = pts[i][0], yi = pts[i][1];
              const xj = pts[j][0], yj = pts[j][1];
              const intersect = ((yi > y) !== (yj > y)) &&
                (x < (xj - xi) * (y - yi) / ((yj - yi) || 0.0001) + xi);
              if (intersect) inside = !inside;
            }
            if (inside) {
              const nx = (x - cx) / ((maxX - minX) * 0.5 || 1);
              const ny = (y - cy) / ((maxY - minY) * 0.5 || 1);
              const light = -nx * 0.55 - ny * 0.75;
              let col = cMid;
              if (light > 0.28) col = cLight;
              else if (light < -0.25) col = cDark;
              this.px(x, y, col, z);
            }
          }
        }
      }

      // Post-process pass: generates crisp 1px dark pixel-art contour and depth separation
      applyOutline(electricAura = 0) {
        const out = new Uint8Array(this.color);
        const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

        for (let y = 1; y < this.h - 1; y++) {
          for (let x = 1; x < this.w - 1; x++) {
            const idx = y * this.w + x;
            const c = this.color[idx];

            if (c === PAL.EMPTY) {
              // Check orthogonal neighbors for external silhouette outline
              let touchesSolid = false;
              let touchesBrightBlade = false;
              for (const [dx, dy] of dirs) {
                const nIdx = (y + dy) * this.w + (x + dx);
                const nc = this.color[nIdx];
                if (nc !== PAL.EMPTY && nc !== PAL.EL_DEEP && nc !== PAL.EL_MID) {
                  touchesSolid = true;
                  if (nc === PAL.SL_HIGH || nc === PAL.EL_BRIGHT || nc === PAL.EL_CORE) {
                    touchesBrightBlade = true;
                  }
                }
              }
              if (touchesSolid) {
                if (electricAura > 1 && !touchesBrightBlade && ((x + y) % 3 === 0)) {
                  out[idx] = PAL.EL_MID;
                } else {
                  out[idx] = PAL.OUTLINE;
                }
              }
            } else if (c !== PAL.OUTLINE && c < PAL.EL_DEEP) {
              // Internal depth-step contour (e.g., front arm/katana over torso)
              const myZ = this.z[idx];
              for (const [dx, dy] of dirs) {
                const nIdx = (y + dy) * this.w + (x + dx);
                const nc = this.color[nIdx];
                if (nc !== PAL.EMPTY && this.z[nIdx] - myZ >= 14) {
                  out[idx] = PAL.OUTLINE;
                  break;
                }
              }
            }
          }
        }
        this.color = out;
      }

      // Export pixel buffer to a crisp 96x96 offscreen HTMLCanvasElement
      toCanvas(flipX = false) {
        const canvas = document.createElement('canvas');
        canvas.width = this.w;
        canvas.height = this.h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        const img = ctx.createImageData(this.w, this.h);
        const data = img.data;

        for (let y = 0; y < this.h; y++) {
          for (let x = 0; x < this.w; x++) {
            const srcX = flipX ? (this.w - 1 - x) : x;
            const cIdx = this.color[y * this.w + srcX];
            const [r, g, b, a] = PALETTE_RGBA[cIdx];
            const dst = (y * this.w + x) * 4;
            data[dst] = r;
            data[dst + 1] = g;
            data[dst + 2] = b;
            data[dst + 3] = a;
          }
        }
        ctx.putImageData(img, 0, 0);
        return canvas;
      }
    }


    function renderSamuraiFrame(pose) {
      const pb = new PixelBuffer96();

      // Default pose parameters with overrides from frame keyframe
      const p = Object.assign({
        hipX: 46,
        hipY: 57,
        torsoLean: 1,       // positive = leaning forward (right)
        chestLift: 0,       // breathing / compression
        headX: 0,
        headY: 0,
        hatTilt: 0,         // negative = tilted up, positive = tilted forward
        aimUp: false,
        // Legs: [kneeX, kneeY, footX, footY] relative to hip
        fLeg: [3, 12, 4, 27],
        bLeg: [-3, 12, -5, 27],
        hakamaFlare: 0,
        // Arms: [elbowX, elbowY, handX, handY] relative to shoulder
        fArm: [2, 8, 6, 13],
        bArm: [-3, 7, -1, 13],
        // Katana state
        sheathed: true,
        swordAngle: 0.25,   // radians when drawn
        swordLen: 34,
        swordHand: 'front', // 'front' or 'back'
        // Kunai state
        kunaiInHand: false,
        kunaiAngle: 0,
        // Secondary motion (waist ribbons phase & velocity)
        ribbonWave: 0,
        ribbonTrailX: -4,
        ribbonTrailY: 10,
        // Special states
        rollMode: false,
        rollAngle: 0,
        electricLevel: 0    // 0 = none, 1 = quick charge/bolt, 2 = heavy storm surge
      }, pose);

      // Special compact somersault sculpt for Roll frames 1..3
      if (p.rollMode) {
        renderRollBallPose(pb, p);
        pb.applyOutline(0);
        return pb;
      }

      const hipX = p.hipX;
      const hipY = p.hipY;
      const shX = hipX + p.torsoLean;
      const shY = hipY - 15 + p.chestLift;
      const headCx = shX + 1 + p.headX;
      const headCy = shY - 7 + p.headY;

      // ----------------------------------------------------------------------
      // A. TRAILING CLOTH RIBBONS (Dark Red & Navy Blue secondary motion)
      // ----------------------------------------------------------------------
      drawSashRibbons(pb, hipX - 3, hipY - 2, p.ribbonTrailX, p.ribbonTrailY, p.ribbonWave);

      // ----------------------------------------------------------------------
      // B. BACK ARM & BRONZE SODE / KOTE (Z = 10..14)
      // ----------------------------------------------------------------------
      const bShX = shX - 3;
      const bShY = shY + 1;
      const bElX = bShX + p.bArm[0];
      const bElY = bShY + p.bArm[1];
      const bHnX = bShX + p.bArm[2];
      const bHnY = bShY + p.bArm[3];

      // Back sleeve (bluish-black/navy)
      pb.limb(bShX, bShY, bElX, bElY, 2.6, 2.2, PAL.BB_DARK, PAL.NV_DARK, PAL.NV_MID, 10);
      // Back forearm + charcoal/bronze kote guard
      pb.limb(bElX, bElY, bHnX, bHnY, 2.0, 1.5, PAL.CH_DARK, PAL.CH_MID, PAL.BZ_MID, 11);
      // Back hand
      pb.cluster(bHnX, bHnY, 1.6, 1.6, PAL.SK_DARK, PAL.SK_LIGHT, PAL.SK_LIGHT, 12);
      // Back bronze sode shoulder plate
      drawSodeArmor(pb, bShX - 1, bShY - 1, 13, false);

      // ----------------------------------------------------------------------
      // C. LEGS, HAKAMA PLEATS, KYAHAN SHIN WRAPS & WARAJI SANDALS (Z = 15..28)
      // ----------------------------------------------------------------------
      drawSamuraiLeg(pb, hipX - 2, hipY + 1, hipX + p.bLeg[0], hipY + p.bLeg[1], hipX + p.bLeg[2], hipY + p.bLeg[3], 15, true);
      drawSamuraiLeg(pb, hipX + 2, hipY + 1, hipX + p.fLeg[0], hipY + p.fLeg[1], hipX + p.fLeg[2], hipY + p.fLeg[3], 24, false);

      // Layered Hakama skirt folds bridging hip & upper thighs
      const flare = p.hakamaFlare;
      pb.poly([
        [hipX - 6, hipY - 1],
        [hipX + 6, hipY - 1],
        [hipX + 8 + flare, hipY + 11],
        [hipX + 1, hipY + 12],
        [hipX - 2, hipY + 10],
        [hipX - 8 - flare, hipY + 11]
      ], PAL.BB_DARK, PAL.BB_MID, PAL.NV_DARK, 22);

      // Crisp vertical hakama pleat shadow lines
      pb.limb(hipX - 2, hipY + 1, hipX - 3 - flare * 0.4, hipY + 10, 0.6, 0.6, PAL.BB_DARK, PAL.BB_DARK, PAL.BB_DARK, 23);
      pb.limb(hipX + 2, hipY + 1, hipX + 3 + flare * 0.4, hipY + 10, 0.6, 0.6, PAL.BB_DARK, PAL.BB_DARK, PAL.BB_DARK, 23);

      // ----------------------------------------------------------------------
      // D. LAYERED TRAVELING KIMONO TORSO & DARK RED OBI SASH (Z = 30..36)
      // ----------------------------------------------------------------------
      pb.poly([
        [shX - 6, shY],
        [shX + 6, shY],
        [hipX + 6, hipY],
        [hipX - 6, hipY]
      ], PAL.BB_DARK, PAL.NV_DARK, PAL.NV_MID, 30);

      // Draped navy traveling haori mantle fold across chest
      pb.poly([
        [shX - 5, shY],
        [shX + 5, shY],
        [hipX + 4, hipY - 3],
        [hipX - 3, hipY - 4]
      ], PAL.NV_DARK, PAL.NV_MID, PAL.NV_LIGHT, 31);

      // Crossover Kimono V-Collar (Eri)
      pb.limb(shX - 2, shY, shX + 2, shY + 6, 1.1, 1.0, PAL.BB_DARK, PAL.NV_LIGHT, PAL.NV_HIGH, 32);
      pb.limb(shX + 3, shY, shX, shY + 6, 1.0, 0.9, PAL.BB_DARK, PAL.BB_MID, PAL.NV_LIGHT, 32);

      // Dark Red Obi Sash wrapped around waist
      pb.poly([
        [hipX - 6, hipY - 4],
        [hipX + 6, hipY - 4],
        [hipX + 6, hipY],
        [hipX - 6, hipY]
      ], PAL.RD_DARK, PAL.RD_MID, PAL.RD_LIGHT, 34);
      // Obi waist knot accent
      pb.cluster(hipX - 4, hipY - 2, 2.2, 2.0, PAL.RD_DARK, PAL.RD_LIGHT, PAL.RD_HIGH, 35);

      // Waist Kunai Holster on right hip with 2 visible miniature steel kunais
      drawKunaiHolster(pb, hipX + 4, hipY - 2, p.kunaiInHand, 36);

      // ----------------------------------------------------------------------
      // E. HEAD, DARK MENPO MASK, EYE GLINT & ASYMMETRIC KASA HAT (Z = 37..43)
      // ----------------------------------------------------------------------
      drawHeadAndKasa(pb, headCx, headCy, p.hatTilt, p.aimUp, p.electricLevel, 37);

      // ----------------------------------------------------------------------
      // F. KATANA (SHEATHED AT HIP OR DRAWN IN HAND) (Z = 38 / 50)
      // ----------------------------------------------------------------------
      if (p.sheathed) {
        drawSheathedKatana(pb, hipX - 3, hipY - 1, p.torsoLean, 39);
      } else {
        // Empty Saya scabbard remaining at hip
        drawEmptySaya(pb, hipX - 4, hipY - 1, 38);
        // Drawn curved Katana wielded by active hand
        const wX = p.swordHand === 'front' ? (shX + 3 + p.fArm[2]) : bHnX;
        const wY = p.swordHand === 'front' ? (shY + 1 + p.fArm[3]) : bHnY;
        drawDrawnKatana(pb, wX, wY, p.swordAngle, p.swordLen, p.electricLevel, 50);
      }

      // ----------------------------------------------------------------------
      // G. FRONT ARM, BRONZE SODE SHOULDER PLATE & KOTE BRACER (Z = 44..48)
      // ----------------------------------------------------------------------
      const fShX = shX + 3;
      const fShY = shY + 1;
      const fElX = fShX + p.fArm[0];
      const fElY = fShY + p.fArm[1];
      const fHnX = fShX + p.fArm[2];
      const fHnY = fShY + p.fArm[3];

      // Upper kimono sleeve
      pb.limb(fShX, fShY, fElX, fElY, 2.8, 2.3, PAL.BB_DARK, PAL.NV_MID, PAL.NV_LIGHT, 44);
      // Forearm with charcoal iron & aged bronze Kote guard
      pb.limb(fElX, fElY, fHnX, fHnY, 2.1, 1.6, PAL.CH_DARK, PAL.CH_LIGHT, PAL.CH_HIGH, 45);
      // Bronze Kote wrist/forearm trim band
      const midFx = (fElX + fHnX) * 0.5;
      const midFy = (fElY + fHnY) * 0.5;
      pb.cluster(midFx, midFy, 1.8, 1.8, PAL.BZ_DARK, PAL.BZ_MID, PAL.BZ_HIGH, 46);
      // Front hand
      pb.cluster(fHnX, fHnY, 1.8, 1.8, PAL.SK_DARK, PAL.SK_LIGHT, PAL.SK_LIGHT, 47);

      // If holding a Kunai for Throw animation, draw pixel kunai in hand
      if (p.kunaiInHand) {
        drawHeldKunai(pb, fHnX, fHnY, p.kunaiAngle, 51);
      }

      // Front Aged Bronze Sode (3-tiered shoulder armor)
      drawSodeArmor(pb, fShX, fShY - 1, 48, true);

      // ----------------------------------------------------------------------
      // H. ELECTRIC CYAN CHARGE SPARKS ON BODY (Only during Lightning Attacks)
      // ----------------------------------------------------------------------
      if (p.electricLevel > 0) {
        drawBodyElectricSparks(pb, shX, shY, hipY, p.electricLevel, p.ribbonWave);
      }

      // Final crisp 1px dark outline & depth contour pass
      pb.applyOutline(p.electricLevel);
      return pb;
    }

    // Helper: Draw 3-tiered aged bronze Samurai Sode (shoulder armor)
    function drawSodeArmor(pb, x, y, z, isFront) {
      const cHi = isFront ? PAL.BZ_HIGH : PAL.BZ_LIGHT;
      const cMd = isFront ? PAL.BZ_LIGHT : PAL.BZ_MID;
      const cDk = PAL.BZ_DARK;
      // Top plate
      pb.rect(x - 3, y - 1, 6, 2, cHi, z);
      // Middle plate
      pb.rect(x - 3, y + 1, 6, 2, cMd, z);
      // Bottom plate
      pb.rect(x - 2, y + 3, 5, 2, cDk, z);
      // Crimson odoshi lacing dot
      pb.px(x, y + 1, PAL.RD_LIGHT, z + 1);
    }

    // Helper: Draw articulated Samurai leg with Hakama thigh, Kyahan wrap & Waraji sandal
    function drawSamuraiLeg(pb, hipX, hipY, kneeX, kneeY, footX, footY, z, isBack) {
      const cDk = PAL.BB_DARK;
      const cMd = isBack ? PAL.BB_DARK : PAL.BB_MID;
      const cHi = isBack ? PAL.BB_MID : PAL.NV_DARK;

      // Upper wide hakama leg
      pb.limb(hipX, hipY, kneeX, kneeY, 3.6, 2.8, cDk, cMd, cHi, z);
      // Lower shin with charcoal Kyahan cloth wrap
      pb.limb(kneeX, kneeY, footX, footY - 2, 2.3, 1.6, PAL.CH_DARK, isBack ? PAL.CH_DARK : PAL.CH_MID, PAL.CH_LIGHT, z + 1);
      // Kyahan cross-binding pixel detail
      const midX = Math.round((kneeX + footX) * 0.5);
      const midY = Math.round((kneeY + footY - 2) * 0.5);
      pb.px(midX, midY, PAL.BB_DARK, z + 2);
      // Tabi sock & Straw Waraji sandal at foot
      pb.rect(footX - 2, footY - 2, 5, 2, isBack ? PAL.BB_DARK : PAL.BB_MID, z + 2);
      pb.rect(footX - 2, footY, 6, 1, isBack ? PAL.ST_DARK : PAL.ST_LIGHT, z + 3);
    }

    // Helper: Draw Head, Dark Menpo Mask, Piercing Eye & Asymmetric Layered Straw Kasa Hat
    function drawHeadAndKasa(pb, cx, cy, hatTilt, aimUp, electricLevel, z) {
      const tiltShift = Math.round(hatTilt * 3);
      const aimShiftY = aimUp ? -2 : 0;

      // Neck & dark cloth scarf wrap
      pb.rect(cx - 3, cy + 2, 6, 4, PAL.BB_DARK, z);
      pb.rect(cx - 2, cy + 3, 5, 2, PAL.CH_DARK, z + 1);

      // Upper face shadowed beneath hat brim
      pb.cluster(cx + 1, cy - 1 + aimShiftY, 3.5, 3.2, PAL.BB_DARK, PAL.BB_MID, PAL.SK_DARK, z + 1);

      // Lower face dark charcoal Menpo cloth/iron mask
      pb.poly([
        [cx - 2, cy + aimShiftY],
        [cx + 4, cy + aimShiftY],
        [cx + 3, cy + 4 + aimShiftY],
        [cx - 2, cy + 4 + aimShiftY]
      ], PAL.CH_DARK, PAL.CH_MID, PAL.CH_LIGHT, z + 2);

      // Piercing eye glint visible beneath the Kasa brim!
      const eyeY = cy - 1 + aimShiftY;
      if (electricLevel > 0) {
        pb.px(cx + 2, eyeY, PAL.EL_BRIGHT, z + 4);
        pb.px(cx + 3, eyeY, PAL.EL_WHITE, z + 4);
        if (electricLevel === 2) {
          pb.px(cx + 1, eyeY - 1, PAL.EL_MID, z + 4);
        }
      } else {
        pb.px(cx + 2, eyeY, PAL.SK_LIGHT, z + 4);
        pb.px(cx + 3, eyeY, PAL.ST_HIGH, z + 4);
      }

      // Dark red chin cord (Ago-himo) securing the Kasa hat
      pb.limb(cx - 2, cy - 1, cx - 1, cy + 4, 0.6, 0.6, PAL.RD_DARK, PAL.RD_MID, PAL.RD_LIGHT, z + 3);

      // Wide Asymmetric Japanese Woven Straw Kasa Hat
      const hy = cy - 4 + aimShiftY;
      const hx = cx - 1;
      const leftBrimX = hx - 14;
      const leftBrimY = hy + 3 - tiltShift;
      const rightBrimX = hx + 13;
      const rightBrimY = hy + 2 + tiltShift + (aimUp ? -2 : 0);
      const peakX = hx - 1;
      const peakY = hy - 6 + Math.round(tiltShift * 0.4);

      // Deep shadow under the Kasa brim
      pb.poly([
        [leftBrimX + 2, leftBrimY + 1],
        [rightBrimX - 1, rightBrimY + 1],
        [hx + 4, hy + 2],
        [hx - 5, hy + 2]
      ], PAL.ST_DEEP, PAL.BB_DARK, PAL.ST_DEEP, z + 3);

      // Main conical straw body (asymmetric wider back sweep, slightly upturned front brim)
      pb.poly([
        [peakX, peakY],
        [peakX + 3, peakY + 1],
        [rightBrimX, rightBrimY],
        [hx + 2, hy + 1],
        [leftBrimX, leftBrimY],
        [peakX - 3, peakY + 1]
      ], PAL.ST_DARK, PAL.ST_MID, PAL.ST_LIGHT, z + 5);

      // Top-left sunlit straw crown highlight ridge
      pb.limb(peakX, peakY, leftBrimX + 3, leftBrimY - 1, 1.1, 0.7, PAL.ST_MID, PAL.ST_LIGHT, PAL.ST_HIGH, z + 6);
      pb.px(peakX, peakY, PAL.ST_HIGH, z + 7);
      pb.px(peakX + 1, peakY, PAL.ST_LIGHT, z + 7);

      // Layered horizontal woven straw texture bands across the Kasa
      for (let bx = leftBrimX + 4; bx <= rightBrimX - 4; bx += 3) {
        const t = (bx - leftBrimX) / (rightBrimX - leftBrimX);
        const bandY = Math.round(leftBrimY * (1 - t) + rightBrimY * t - Math.sin(t * Math.PI) * 3.5);
        pb.px(bx, bandY, PAL.ST_DARK, z + 6);
        pb.px(bx + 1, bandY - 1, PAL.ST_HIGH, z + 6);
      }
    }

    // Helper: Draw flowing Dark Red & Navy Blue trailing cloth ribbons
    function drawSashRibbons(pb, anchorX, anchorY, trailX, trailY, wavePhase) {
      const segs = 7;
      // Primary longer Dark Red ribbon
      let prevX = anchorX;
      let prevY = anchorY;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const ripple = Math.sin(wavePhase + i * 1.15) * (1.2 + t * 2.2);
        const nx = anchorX + trailX * t * 1.85;
        const ny = anchorY + trailY * t * 1.15 + ripple;
        const radius = Math.max(0.7, 1.6 - t * 0.8);
        const z = i <= 2 ? 33 : 12;
        pb.limb(prevX, prevY, nx, ny, radius, radius * 0.85, PAL.RD_DARK, PAL.RD_MID, PAL.RD_HIGH, z);
        prevX = nx;
        prevY = ny;
      }

      // Secondary shorter Navy-Indigo under-ribbon
      prevX = anchorX + 1;
      prevY = anchorY + 1;
      for (let i = 1; i <= 5; i++) {
        const t = i / 5;
        const ripple = Math.cos(wavePhase + i * 1.3) * (1.0 + t * 1.8);
        const nx = anchorX + 1 + trailX * t * 1.35;
        const ny = anchorY + 1 + trailY * t * 1.05 + ripple;
        const z = i <= 2 ? 32 : 11;
        pb.limb(prevX, prevY, nx, ny, 1.3 - t * 0.5, 0.8, PAL.BB_DARK, PAL.NV_MID, PAL.NV_HIGH, z);
        prevX = nx;
        prevY = ny;
      }
    }

    // Helper: Waist Kunai Holster with visible steel kunais
    function drawKunaiHolster(pb, x, y, oneDrawn, z) {
      // Leather/bronze pouch
      pb.rect(x - 1, y - 1, 3, 4, PAL.BZ_DARK, z);
      pb.px(x, y, PAL.BZ_MID, z + 1);
      // Kunai #1 (always visible)
      pb.px(x, y - 2, PAL.RD_LIGHT, z + 1);
      pb.px(x, y + 3, PAL.SL_MID, z + 1);
      // Kunai #2 (hidden when drawn into hand during Throw)
      if (!oneDrawn) {
        pb.px(x + 1, y - 2, PAL.RD_MID, z + 1);
        pb.px(x + 1, y + 3, PAL.SL_HIGH, z + 1);
      }
    }

    // Helper: Sheathed Katana at left hip
    function drawSheathedKatana(pb, hipX, hipY, lean, z) {
      const ang = -0.38 + lean * 0.03;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      // Saya scabbard extending backward-upward behind hip
      const tipX = hipX - cos * 24;
      const tipY = hipY - sin * 24 - 3;
      pb.limb(hipX + cos * 3, hipY + sin * 3, tipX, tipY, 1.3, 1.0, PAL.BB_DARK, PAL.NV_MID, PAL.NV_HIGH, z);
      // Aged bronze Kojiri tip cap
      pb.cluster(tipX, tipY, 1.1, 1.1, PAL.BZ_DARK, PAL.BZ_LIGHT, PAL.BZ_HIGH, z + 1);
      // Red Sageo cord wrap on scabbard
      pb.px(hipX - cos * 6, hipY - sin * 6, PAL.RD_LIGHT, z + 1);
      // Aged bronze Tsuba guard
      const tsubaX = hipX + cos * 4;
      const tsubaY = hipY + sin * 4;
      pb.cluster(tsubaX, tsubaY, 1.6, 2.0, PAL.BZ_DARK, PAL.BZ_LIGHT, PAL.BZ_HIGH, z + 2);
      // Red-wrapped Tsuka hilt extending forward
      const hiltX = tsubaX + cos * 7;
      const hiltY = tsubaY + sin * 7;
      pb.limb(tsubaX, tsubaY, hiltX, hiltY, 1.2, 1.2, PAL.RD_DARK, PAL.RD_MID, PAL.RD_HIGH, z + 1);
      pb.px(hiltX, hiltY, PAL.BZ_HIGH, z + 2);
    }

    // Helper: Empty Saya scabbard when Katana is drawn
    function drawEmptySaya(pb, hipX, hipY, z) {
      const tipX = hipX - 22;
      const tipY = hipY + 5;
      pb.limb(hipX + 2, hipY - 1, tipX, tipY, 1.2, 0.9, PAL.BB_DARK, PAL.NV_DARK, PAL.NV_MID, z);
      pb.px(tipX, tipY, PAL.BZ_LIGHT, z + 1);
      pb.px(hipX - 4, hipY, PAL.RD_MID, z + 1);
    }

    // Helper: Drawn curved Katana with forged steel blade, hamon edge & bronze tsuba
    function drawDrawnKatana(pb, handX, handY, angle, length, electricLevel, z) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      // Normal vector for subtle traditional Japanese curvature (sori)
      const nx = sin;
      const ny = -cos;

      // Pommel & Tsuka hilt behind hand
      const pomX = handX - cos * 5;
      const pomY = handY - sin * 5;
      const tsubaX = handX + cos * 3;
      const tsubaY = handY + sin * 3;
      pb.limb(pomX, pomY, tsubaX, tsubaY, 1.2, 1.2, PAL.RD_DARK, PAL.RD_MID, PAL.RD_HIGH, z);
      pb.px(pomX, pomY, PAL.BZ_HIGH, z + 1);

      // Aged bronze Tsuba handguard
      pb.limb(tsubaX - nx * 2.2, tsubaY - ny * 2.2, tsubaX + nx * 2.2, tsubaY + ny * 2.2, 1.1, 1.1, PAL.BZ_DARK, PAL.BZ_LIGHT, PAL.BZ_HIGH, z + 2);

      // Curved steel blade from tsuba to kissaki tip
      const steps = Math.max(16, length * 2);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const curve = Math.sin(t * Math.PI) * 1.4; // subtle upward sori curve
        const bx = tsubaX + cos * (length * t) + nx * curve;
        const by = tsubaY + sin * (length * t) + ny * curve;

        // Taper near the kissaki point
        const width = t > 0.86 ? 0.7 : 1.25;
        const spineCol = electricLevel > 0 ? PAL.EL_MID : PAL.SL_DARK;
        const bodyCol = electricLevel > 0 ? PAL.EL_BRIGHT : PAL.SL_MID;
        const edgeCol = electricLevel > 0 ? PAL.EL_WHITE : PAL.SL_HIGH;

        pb.px(bx, by, bodyCol, z + 1);
        if (width > 1.0) {
          pb.px(bx + nx * 0.8, by + ny * 0.8, spineCol, z + 1);
          pb.px(bx - nx * 0.8, by - ny * 0.8, edgeCol, z + 2);
        } else {
          pb.px(bx, by, edgeCol, z + 2);
        }
      }
    }

    // Helper: Kunai held in hand before throwing
    function drawHeldKunai(pb, handX, handY, angle, z) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      pb.px(handX - cos * 3, handY - sin * 3, PAL.RD_LIGHT, z);
      pb.limb(handX - cos * 2, handY - sin * 2, handX + cos * 3, handY + sin * 3, 0.8, 0.8, PAL.CH_DARK, PAL.CH_MID, PAL.CH_LIGHT, z);
      pb.limb(handX + cos * 3, handY + sin * 3, handX + cos * 8, handY + sin * 8, 1.3, 0.4, PAL.SL_DARK, PAL.SL_MID, PAL.SL_HIGH, z + 1);
    }

    // Helper: Electric cyan arcs crackling on character during Lightning Attacks
    function drawBodyElectricSparks(pb, shX, shY, hipY, level, phase) {
      const count = level === 2 ? 12 : 5;
      for (let i = 0; i < count; i++) {
        const a = phase * 2.1 + (i * Math.PI * 2) / count;
        const rad = level === 2 ? (11 + (i % 3) * 4) : (8 + (i % 2) * 3);
        const sx = Math.round(shX + Math.cos(a) * rad);
        const sy = Math.round((shY + hipY) * 0.5 + Math.sin(a) * rad * 0.85);
        pb.px(sx, sy, PAL.EL_BRIGHT, 55);
        pb.px(sx + (i % 2 === 0 ? 1 : -1), sy - 1, PAL.EL_WHITE, 56);
        if (level === 2) {
          pb.px(sx - 1, sy + 1, PAL.EL_MID, 54);
        }
      }
    }

    // Helper: Compact full-body somersault pose for Roll frames 1, 2, 3
    function renderRollBallPose(pb, p) {
      const cx = p.hipX;
      const cy = p.hipY;
      const rot = p.rollAngle;

      // Dynamic circular red sash trail wrapping around the roll
      for (let i = 0; i < 14; i++) {
        const a = rot - 0.6 - i * 0.22;
        const rx = cx + Math.cos(a) * 12;
        const ry = cy + Math.sin(a) * 10;
        pb.cluster(rx, ry, 1.4, 1.2, PAL.RD_DARK, PAL.RD_MID, PAL.RD_HIGH, 48);
      }

      // Tucked torso & hakama core ball
      pb.cluster(cx, cy, 8.5, 7.5, PAL.BB_DARK, PAL.BB_MID, PAL.NV_MID, 30);
      pb.cluster(cx + Math.cos(rot) * 2, cy + Math.sin(rot) * 2, 6.0, 5.5, PAL.NV_DARK, PAL.NV_MID, PAL.NV_LIGHT, 32);

      // Rotating straw Kasa hat tucked along the roll perimeter
      const hatX = cx + Math.cos(rot) * 7;
      const hatY = cy + Math.sin(rot) * 6;
      pb.cluster(hatX, hatY, 5.5, 3.8, PAL.ST_DARK, PAL.ST_MID, PAL.ST_HIGH, 40);

      // Rotating bronze Sode armor & dark red Obi band
      const armX = cx + Math.cos(rot + 2.1) * 6;
      const armY = cy + Math.sin(rot + 2.1) * 5;
      pb.cluster(armX, armY, 3.0, 2.5, PAL.BZ_DARK, PAL.BZ_MID, PAL.BZ_HIGH, 42);

      // Tucked legs/sandals rotating on opposite side
      const footX = cx + Math.cos(rot + Math.PI) * 8;
      const footY = cy + Math.sin(rot + Math.PI) * 7;
      pb.cluster(footX, footY, 3.2, 2.5, PAL.CH_DARK, PAL.CH_MID, PAL.ST_LIGHT, 38);
    }


    const ANIMATION_SPECS = [
      {
        id: 'idle',
        name: 'Idle',
        category: 'movement',
        fps: 7,
        loop: true,
        frames: [
          { hipY: 57, chestLift: 0, hatTilt: 0.0, ribbonWave: 0.0, ribbonTrailX: -4, ribbonTrailY: 11, fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13] },
          { hipY: 57, chestLift: 0, hatTilt: -0.05, ribbonWave: 1.05, ribbonTrailX: -4.5, ribbonTrailY: 11, fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13] },
          { hipY: 57, chestLift: -1, hatTilt: -0.15, ribbonWave: 2.09, ribbonTrailX: -5, ribbonTrailY: 10.5, fArm: [2, 7, 6, 12], bArm: [-3, 6, -1, 12] },
          { hipY: 57, chestLift: -1, hatTilt: -0.1, ribbonWave: 3.14, ribbonTrailX: -4.5, ribbonTrailY: 10.5, fArm: [2, 7, 6, 12], bArm: [-3, 6, -1, 12] },
          { hipY: 57, chestLift: 0, hatTilt: 0.05, ribbonWave: 4.19, ribbonTrailX: -4, ribbonTrailY: 11, fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13] },
          { hipY: 57, chestLift: 0, hatTilt: 0.05, ribbonWave: 5.24, ribbonTrailX: -3.5, ribbonTrailY: 11, fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13] }
        ]
      },
      {
        id: 'run',
        name: 'Run',
        category: 'movement',
        fps: 14,
        loop: true,
        frames: [
          // 8-frame agile forward-leaning sprint cycle
          { hipX: 47, hipY: 57, torsoLean: 5, hatTilt: 0.35, hakamaFlare: 2, ribbonWave: 0.0, ribbonTrailX: -12, ribbonTrailY: 2, fLeg: [8, 11, 13, 25], bLeg: [-6, 11, -13, 23], fArm: [-4, 6, -1, 11], bArm: [5, 5, 10, 9] },
          { hipX: 47, hipY: 59, torsoLean: 6, hatTilt: 0.45, hakamaFlare: 3, ribbonWave: 0.78, ribbonTrailX: -13, ribbonTrailY: 1, fLeg: [6, 13, 8, 25], bLeg: [-4, 12, -10, 21], fArm: [-2, 7, 2, 11], bArm: [3, 6, 7, 10] },
          { hipX: 47, hipY: 58, torsoLean: 5, hatTilt: 0.4, hakamaFlare: 2, ribbonWave: 1.57, ribbonTrailX: -12, ribbonTrailY: 2, fLeg: [2, 13, 1, 26], bLeg: [1, 10, -4, 19], fArm: [1, 7, 5, 10], bArm: [-1, 7, 2, 11] },
          { hipX: 47, hipY: 56, torsoLean: 5, hatTilt: 0.3, hakamaFlare: 2, ribbonWave: 2.35, ribbonTrailX: -11, ribbonTrailY: 3, fLeg: [-4, 12, -9, 25], bLeg: [7, 9, 9, 21], fArm: [4, 5, 9, 8], bArm: [-4, 6, -1, 11] },
          { hipX: 47, hipY: 57, torsoLean: 5, hatTilt: 0.35, hakamaFlare: 2, ribbonWave: 3.14, ribbonTrailX: -12, ribbonTrailY: 2, fLeg: [-7, 11, -13, 23], bLeg: [8, 11, 13, 25], fArm: [5, 5, 10, 8], bArm: [-4, 6, -1, 11] },
          { hipX: 47, hipY: 59, torsoLean: 6, hatTilt: 0.45, hakamaFlare: 3, ribbonWave: 3.92, ribbonTrailX: -13, ribbonTrailY: 1, fLeg: [-4, 12, -10, 20], bLeg: [6, 13, 8, 25], fArm: [3, 6, 7, 10], bArm: [-2, 7, 2, 11] },
          { hipX: 47, hipY: 58, torsoLean: 5, hatTilt: 0.4, hakamaFlare: 2, ribbonWave: 4.71, ribbonTrailX: -12, ribbonTrailY: 2, fLeg: [1, 10, -4, 18], bLeg: [2, 13, 1, 26], fArm: [-1, 7, 2, 11], bArm: [1, 7, 5, 10] },
          { hipX: 47, hipY: 56, torsoLean: 5, hatTilt: 0.3, hakamaFlare: 2, ribbonWave: 5.49, ribbonTrailX: -11, ribbonTrailY: 3, fLeg: [7, 9, 10, 21], bLeg: [-4, 12, -9, 25], fArm: [-4, 6, -1, 11], bArm: [4, 5, 9, 8] }
        ]
      },
      {
        id: 'jump',
        name: 'Jump',
        category: 'movement',
        fps: 11,
        loop: false,
        frames: [
          // Frame 0: Anticipation crouch
          { hipX: 46, hipY: 63, torsoLean: 4, hatTilt: 0.25, hakamaFlare: 3, ribbonWave: 0.2, ribbonTrailX: -6, ribbonTrailY: 9, fLeg: [7, 9, 4, 21], bLeg: [-5, 10, -5, 21], fArm: [1, 7, 5, 11], bArm: [-4, 6, -2, 11] },
          // Frame 1: Explosive upward push-off
          { hipX: 46, hipY: 52, torsoLean: 2, hatTilt: -0.15, hakamaFlare: -1, ribbonWave: 1.0, ribbonTrailX: -5, ribbonTrailY: 16, fLeg: [4, 13, 3, 28], bLeg: [-3, 14, -4, 29], fArm: [4, 4, 8, 2], bArm: [-4, 4, -7, 3] },
          // Frame 2: Mid-air ascent with raised knee
          { hipX: 46, hipY: 48, torsoLean: 2, hatTilt: -0.1, hakamaFlare: 1, ribbonWave: 1.8, ribbonTrailX: -6, ribbonTrailY: 17, fLeg: [7, 8, 5, 19], bLeg: [-3, 13, -5, 26], fArm: [4, 5, 8, 6], bArm: [-5, 5, -7, 7] },
          // Frame 3: Apex poise
          { hipX: 46, hipY: 47, torsoLean: 2, hatTilt: 0.05, hakamaFlare: 1, ribbonWave: 2.5, ribbonTrailX: -6, ribbonTrailY: 14, fLeg: [6, 9, 5, 20], bLeg: [-4, 11, -5, 23], fArm: [3, 6, 7, 9], bArm: [-4, 6, -5, 10] }
        ]
      },
      {
        id: 'fall',
        name: 'Fall',
        category: 'movement',
        fps: 10,
        loop: true,
        frames: [
          // Distinct downward fall with upward-billowing kimono and ribbons
          { hipX: 46, hipY: 51, torsoLean: 1, hatTilt: -0.25, hakamaFlare: 4, ribbonWave: 0.0, ribbonTrailX: -7, ribbonTrailY: -8, fLeg: [5, 11, 5, 24], bLeg: [-4, 12, -5, 25], fArm: [5, 3, 9, 1], bArm: [-5, 3, -9, 1] },
          { hipX: 46, hipY: 52, torsoLean: 1, hatTilt: -0.3, hakamaFlare: 5, ribbonWave: 2.1, ribbonTrailX: -8, ribbonTrailY: -9, fLeg: [5, 10, 5, 23], bLeg: [-4, 11, -5, 24], fArm: [5, 2, 9, 0], bArm: [-5, 2, -9, 0] },
          { hipX: 46, hipY: 51, torsoLean: 1, hatTilt: -0.25, hakamaFlare: 4, ribbonWave: 4.2, ribbonTrailX: -7, ribbonTrailY: -8, fLeg: [5, 11, 5, 24], bLeg: [-4, 12, -5, 25], fArm: [5, 3, 9, 1], bArm: [-5, 3, -9, 1] }
        ]
      },
      {
        id: 'landing',
        name: 'Landing',
        category: 'movement',
        fps: 12,
        loop: false,
        frames: [
          // Deep knee-bend compression absorbing impact
          { hipX: 46, hipY: 64, torsoLean: 4, hatTilt: 0.4, hakamaFlare: 4, ribbonWave: 0.4, ribbonTrailX: -8, ribbonTrailY: 8, fLeg: [8, 8, 6, 20], bLeg: [-6, 9, -6, 20], fArm: [3, 7, 7, 11], bArm: [-4, 7, -6, 11] },
          { hipX: 46, hipY: 60, torsoLean: 2, hatTilt: 0.2, hakamaFlare: 2, ribbonWave: 1.2, ribbonTrailX: -6, ribbonTrailY: 10, fLeg: [5, 10, 5, 24], bLeg: [-4, 11, -5, 24], fArm: [2, 8, 6, 12], bArm: [-3, 7, -3, 12] },
          { hipX: 46, hipY: 58, torsoLean: 1, hatTilt: 0.05, hakamaFlare: 1, ribbonWave: 2.0, ribbonTrailX: -5, ribbonTrailY: 11, fLeg: [4, 11, 4, 26], bLeg: [-3, 12, -5, 26], fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13] }
        ]
      },
      {
        id: 'roll',
        name: 'Roll',
        category: 'movement',
        fps: 15,
        loop: false,
        frames: [
          // Frame 0: Forward dive entry
          { hipX: 48, hipY: 63, torsoLean: 8, hatTilt: 0.65, hakamaFlare: 1, ribbonWave: 0.5, ribbonTrailX: -10, ribbonTrailY: -2, fLeg: [6, 9, 3, 21], bLeg: [-5, 10, -8, 20], fArm: [6, 7, 10, 12], bArm: [3, 7, 7, 12] },
          // Frames 1..3: Full ground somersault sequence
          { rollMode: true, hipX: 49, hipY: 74, rollAngle: 0.8 },
          { rollMode: true, hipX: 50, hipY: 73, rollAngle: 2.6 },
          { rollMode: true, hipX: 50, hipY: 75, rollAngle: 4.5 },
          // Frame 4: Uncoiling onto lead foot
          { hipX: 49, hipY: 63, torsoLean: 5, hatTilt: 0.35, hakamaFlare: 2, ribbonWave: 2.8, ribbonTrailX: -9, ribbonTrailY: 6, fLeg: [8, 9, 7, 21], bLeg: [-5, 11, -7, 21], fArm: [3, 7, 7, 11], bArm: [-3, 7, -1, 12] },
          // Frame 5: Low balanced exit crouch
          { hipX: 47, hipY: 59, torsoLean: 2, hatTilt: 0.1, hakamaFlare: 1, ribbonWave: 3.6, ribbonTrailX: -6, ribbonTrailY: 10, fLeg: [5, 11, 5, 25], bLeg: [-4, 11, -5, 25], fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13] }
        ]
      },
      {
        id: 'dash',
        name: 'Dash',
        category: 'movement',
        fps: 15,
        loop: false,
        frames: [
          // Frame 0: Coiled iai launch crouch
          { hipX: 44, hipY: 62, torsoLean: 5, hatTilt: 0.35, hakamaFlare: 2, ribbonWave: 0.2, ribbonTrailX: -8, ribbonTrailY: 6, fLeg: [7, 9, 6, 22], bLeg: [-6, 10, -9, 22], fArm: [-2, 8, 1, 12], bArm: [-4, 7, -2, 12] },
          // Frame 1: Explosive ultra-low horizontal burst
          { hipX: 51, hipY: 63, torsoLean: 10, hatTilt: 0.65, hakamaFlare: 3, ribbonWave: 1.4, ribbonTrailX: -16, ribbonTrailY: -1, fLeg: [9, 8, 12, 21], bLeg: [-8, 9, -15, 20], fArm: [-3, 7, 0, 11], bArm: [-6, 6, -9, 10] },
          // Frame 2: Peak aerodynamic dash streak
          { hipX: 53, hipY: 63, torsoLean: 11, hatTilt: 0.7, hakamaFlare: 3, ribbonWave: 2.6, ribbonTrailX: -17, ribbonTrailY: -2, fLeg: [10, 8, 13, 21], bLeg: [-9, 8, -16, 19], fArm: [-4, 7, -1, 11], bArm: [-7, 6, -10, 9] },
          // Frame 3: Sharp heel-plant braking skid
          { hipX: 49, hipY: 60, torsoLean: 0, hatTilt: -0.1, hakamaFlare: 2, ribbonWave: 3.8, ribbonTrailX: -10, ribbonTrailY: 5, fLeg: [8, 10, 10, 24], bLeg: [-5, 11, -7, 24], fArm: [3, 7, 7, 11], bArm: [-4, 6, -6, 10] },
          // Frame 4: Balanced stop recovery
          { hipX: 47, hipY: 58, torsoLean: 1, hatTilt: 0.0, hakamaFlare: 1, ribbonWave: 4.8, ribbonTrailX: -6, ribbonTrailY: 10, fLeg: [4, 11, 5, 26], bLeg: [-3, 12, -5, 26], fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13] }
        ]
      },
      {
        id: 'hurt',
        name: 'Hurt',
        category: 'movement',
        fps: 10,
        loop: false,
        frames: [
          // Frame 0: Sharp impact recoil snap
          { hipX: 42, hipY: 58, torsoLean: -4, hatTilt: -0.55, hakamaFlare: 2, ribbonWave: 0.5, ribbonTrailX: 5, ribbonTrailY: 9, fLeg: [4, 11, 6, 26], bLeg: [-4, 11, -6, 26], fArm: [4, 4, 8, 3], bArm: [-5, 4, -8, 5] },
          // Frame 1: Staggered off-balance recoil
          { hipX: 43, hipY: 60, torsoLean: -2, hatTilt: -0.35, hakamaFlare: 1, ribbonWave: 1.8, ribbonTrailX: 2, ribbonTrailY: 11, fLeg: [5, 10, 6, 24], bLeg: [-5, 10, -7, 24], fArm: [3, 6, 7, 8], bArm: [-4, 6, -6, 9] },
          // Frame 2: Gritted recovery
          { hipX: 45, hipY: 58, torsoLean: 0, hatTilt: -0.1, hakamaFlare: 0, ribbonWave: 3.0, ribbonTrailX: -3, ribbonTrailY: 11, fLeg: [4, 11, 5, 26], bLeg: [-3, 12, -5, 26], fArm: [2, 8, 6, 12], bArm: [-3, 7, -2, 12] }
        ]
      },
      {
        id: 'attack1',
        name: 'Attack 1 (Corte Horizontal)',
        category: 'combat',
        fps: 14,
        loop: false,
        frames: [
          // Frame 0: Coiled wind-up anticipation, drawing blade back
          { hipX: 44, hipY: 59, torsoLean: -2, hatTilt: 0.15, hakamaFlare: 1, ribbonWave: 0.3, ribbonTrailX: -6, ribbonTrailY: 10, fLeg: [5, 11, 6, 25], bLeg: [-4, 11, -6, 25], fArm: [-4, 6, -6, 8], bArm: [-2, 8, 1, 13], sheathed: false, swordAngle: -2.4, swordLen: 34 },
          // Frame 1: Explosive torso rotation, blade whipping forward
          { hipX: 49, hipY: 58, torsoLean: 5, hatTilt: 0.3, hakamaFlare: 2, ribbonWave: 1.2, ribbonTrailX: -12, ribbonTrailY: 5, fLeg: [8, 10, 10, 26], bLeg: [-5, 11, -8, 26], fArm: [4, 6, 9, 7], bArm: [-4, 7, -6, 11], sheathed: false, swordAngle: -0.35, swordLen: 36 },
          // Frame 2: Peak horizontal slash impact (VFX arc triggers here!)
          { hipX: 51, hipY: 58, torsoLean: 6, hatTilt: 0.35, hakamaFlare: 3, ribbonWave: 2.2, ribbonTrailX: -14, ribbonTrailY: 4, fLeg: [9, 10, 11, 26], bLeg: [-6, 11, -9, 26], fArm: [6, 5, 12, 6], bArm: [-5, 7, -7, 11], sheathed: false, swordAngle: 0.05, swordLen: 36 },
          // Frame 3: Wide follow-through across body
          { hipX: 50, hipY: 58, torsoLean: 4, hatTilt: 0.25, hakamaFlare: 2, ribbonWave: 3.3, ribbonTrailX: -11, ribbonTrailY: 6, fLeg: [8, 10, 10, 26], bLeg: [-5, 11, -8, 26], fArm: [2, 8, -2, 11], bArm: [-4, 7, -5, 12], sheathed: false, swordAngle: 2.55, swordLen: 33 },
          // Frame 4: Controlled blade deceleration
          { hipX: 48, hipY: 58, torsoLean: 2, hatTilt: 0.1, hakamaFlare: 1, ribbonWave: 4.2, ribbonTrailX: -7, ribbonTrailY: 9, fLeg: [6, 11, 7, 26], bLeg: [-4, 12, -6, 26], fArm: [1, 8, 2, 12], bArm: [-3, 7, -2, 13], sheathed: false, swordAngle: 1.9, swordLen: 33 },
          // Frame 5: Return to poised stance
          { hipX: 46, hipY: 57, torsoLean: 1, hatTilt: 0.0, hakamaFlare: 0, ribbonWave: 5.0, ribbonTrailX: -5, ribbonTrailY: 11, fLeg: [4, 11, 4, 27], bLeg: [-3, 12, -5, 27], fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13], sheathed: true }
        ]
      },
      {
        id: 'attack2',
        name: 'Attack 2 (Corte Ascendente)',
        category: 'combat',
        fps: 14,
        loop: false,
        frames: [
          // Frame 0: Deep low tiger-crouch wind-up, blade held low near rear ankle
          { hipX: 44, hipY: 63, torsoLean: 3, hatTilt: 0.25, hakamaFlare: 3, ribbonWave: 0.2, ribbonTrailX: -7, ribbonTrailY: 8, fLeg: [7, 8, 6, 21], bLeg: [-5, 9, -7, 21], fArm: [-2, 8, -3, 14], bArm: [-4, 7, -5, 12], sheathed: false, swordAngle: 2.35, swordLen: 34 },
          // Frame 1: Stepping forward and uncoiling hips upward
          { hipX: 48, hipY: 59, torsoLean: 4, hatTilt: 0.1, hakamaFlare: 2, ribbonWave: 1.1, ribbonTrailX: -10, ribbonTrailY: 7, fLeg: [8, 10, 9, 25], bLeg: [-5, 11, -8, 25], fArm: [4, 7, 8, 9], bArm: [-4, 7, -5, 11], sheathed: false, swordAngle: 0.45, swordLen: 35 },
          // Frame 2: Explosive rising diagonal slash (VFX upward arc triggers here!)
          { hipX: 50, hipY: 55, torsoLean: 3, hatTilt: -0.25, hakamaFlare: 1, ribbonWave: 2.1, ribbonTrailX: -11, ribbonTrailY: 12, fLeg: [7, 12, 8, 29], bLeg: [-5, 13, -7, 29], fArm: [5, 1, 9, -4], bArm: [-4, 6, -5, 11], sheathed: false, swordAngle: -0.95, swordLen: 36 },
          // Frame 3: Overhead peak extension
          { hipX: 50, hipY: 54, torsoLean: 2, hatTilt: -0.35, hakamaFlare: 1, ribbonWave: 3.0, ribbonTrailX: -9, ribbonTrailY: 14, fLeg: [7, 12, 8, 30], bLeg: [-5, 13, -7, 30], fArm: [4, -1, 7, -6], bArm: [-4, 6, -4, 11], sheathed: false, swordAngle: -1.45, swordLen: 35 },
          // Frame 4: High follow-through poise
          { hipX: 49, hipY: 56, torsoLean: 2, hatTilt: -0.2, hakamaFlare: 1, ribbonWave: 3.9, ribbonTrailX: -8, ribbonTrailY: 12, fArm: [4, 1, 7, -3], bArm: [-4, 7, -4, 12], fLeg: [6, 11, 7, 28], bLeg: [-4, 12, -6, 28], sheathed: false, swordAngle: -1.25, swordLen: 34 },
          // Frame 5: Descending recovery
          { hipX: 47, hipY: 57, torsoLean: 1, hatTilt: -0.05, hakamaFlare: 0, ribbonWave: 4.8, ribbonTrailX: -6, ribbonTrailY: 11, fArm: [3, 6, 6, 9], bArm: [-3, 7, -2, 13], fLeg: [5, 11, 5, 27], bLeg: [-3, 12, -5, 27], sheathed: false, swordAngle: -0.3, swordLen: 34 },
          // Frame 6: Grounded ready stance
          { hipX: 46, hipY: 57, torsoLean: 1, hatTilt: 0.0, hakamaFlare: 0, ribbonWave: 5.5, ribbonTrailX: -4, ribbonTrailY: 11, fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13], sheathed: true }
        ]
      },
      {
        id: 'throw',
        name: 'Throw (Kunai)',
        category: 'combat',
        fps: 13,
        loop: false,
        frames: [
          // Frame 0: Reaching back to waist kunai holster
          { hipX: 45, hipY: 58, torsoLean: 0, hatTilt: 0.05, ribbonWave: 0.3, ribbonTrailX: -5, ribbonTrailY: 10, fLeg: [4, 11, 5, 26], bLeg: [-3, 12, -5, 26], fArm: [-1, 8, 1, 13], bArm: [2, 6, 6, 8], kunaiInHand: false },
          // Frame 1: Drawing steel kunai, torso coiled back
          { hipX: 44, hipY: 59, torsoLean: -2, hatTilt: -0.05, ribbonWave: 1.2, ribbonTrailX: -6, ribbonTrailY: 10, fLeg: [5, 11, 6, 25], bLeg: [-4, 11, -6, 25], fArm: [-4, 4, -5, 1], bArm: [3, 5, 8, 6], kunaiInHand: true, kunaiAngle: -0.3 },
          // Frame 2: Whipping forward throw release (spawns kunai projectile!)
          { hipX: 49, hipY: 58, torsoLean: 5, hatTilt: 0.2, ribbonWave: 2.3, ribbonTrailX: -11, ribbonTrailY: 6, fLeg: [8, 10, 9, 26], bLeg: [-5, 11, -8, 26], fArm: [5, 4, 11, 5], bArm: [-4, 7, -6, 11], kunaiInHand: false },
          // Frame 3: Extended throwing follow-through
          { hipX: 48, hipY: 58, torsoLean: 3, hatTilt: 0.15, ribbonWave: 3.4, ribbonTrailX: -9, ribbonTrailY: 8, fLeg: [7, 11, 8, 26], bLeg: [-4, 12, -7, 26], fArm: [4, 6, 9, 9], bArm: [-3, 7, -4, 12], kunaiInHand: false },
          // Frame 4: Balanced recovery
          { hipX: 46, hipY: 57, torsoLean: 1, hatTilt: 0.0, ribbonWave: 4.5, ribbonTrailX: -5, ribbonTrailY: 11, fLeg: [4, 11, 4, 27], bLeg: [-3, 12, -5, 27], fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13], kunaiInHand: false }
        ]
      },
      {
        id: 'lightning1',
        name: 'Lightning Attack 1',
        category: 'lightning',
        fps: 13,
        loop: false,        frames: [
          // Frame 0: Swift iai draw stance, electric cyan sparks snapping
          { hipX: 45, hipY: 60, torsoLean: 3, hatTilt: 0.2, hakamaFlare: 2, ribbonWave: 0.4, ribbonTrailX: -7, ribbonTrailY: 8, fLeg: [6, 10, 7, 24], bLeg: [-4, 11, -6, 24], fArm: [-1, 8, 2, 12], bArm: [-3, 7, 0, 12], sheathed: true, electricLevel: 1 },
          // Frame 1: High-voltage charge along drawn blade
          { hipX: 44, hipY: 61, torsoLean: 2, hatTilt: 0.15, hakamaFlare: 2, ribbonWave: 1.4, ribbonTrailX: -8, ribbonTrailY: 7, fLeg: [6, 10, 7, 23], bLeg: [-5, 10, -7, 23], fArm: [-2, 7, 1, 10], bArm: [-3, 7, -1, 12], sheathed: false, swordAngle: -0.1, swordLen: 34, electricLevel: 1 },
          // Frame 2: Explosive forward lunge & lightning discharge!
          { hipX: 52, hipY: 59, torsoLean: 7, hatTilt: 0.4, hakamaFlare: 3, ribbonWave: 2.5, ribbonTrailX: -15, ribbonTrailY: 2, fLeg: [10, 10, 12, 25], bLeg: [-7, 10, -12, 24], fArm: [6, 5, 12, 6], bArm: [-5, 6, -8, 10], sheathed: false, swordAngle: 0.0, swordLen: 36, electricLevel: 1 },
          // Frame 3: Peak electric discharge sustain
          { hipX: 52, hipY: 59, torsoLean: 7, hatTilt: 0.4, hakamaFlare: 3, ribbonWave: 3.6, ribbonTrailX: -14, ribbonTrailY: 3, fLeg: [10, 10, 12, 25], bLeg: [-7, 10, -12, 24], fArm: [6, 5, 12, 6], bArm: [-5, 6, -8, 10], sheathed: false, swordAngle: 0.04, swordLen: 36, electricLevel: 1 },
          // Frame 4: Crackling residual follow-through
          { hipX: 50, hipY: 58, torsoLean: 4, hatTilt: 0.25, hakamaFlare: 2, ribbonWave: 4.6, ribbonTrailX: -10, ribbonTrailY: 6, fLeg: [8, 10, 9, 26], bLeg: [-5, 11, -8, 26], fArm: [4, 7, 9, 9], bArm: [-4, 7, -5, 12], sheathed: false, swordAngle: 0.35, swordLen: 35, electricLevel: 1 },
          // Frame 5: Static dissipation along steel blade
          { hipX: 48, hipY: 58, torsoLean: 2, hatTilt: 0.1, hakamaFlare: 1, ribbonWave: 5.4, ribbonTrailX: -7, ribbonTrailY: 9, fLeg: [6, 11, 6, 26], bLeg: [-4, 12, -6, 26], fArm: [3, 8, 6, 11], bArm: [-3, 7, -2, 13], sheathed: false, swordAngle: 0.6, swordLen: 34, electricLevel: 0 },
          // Frame 6: Crisp recovery stance
          { hipX: 46, hipY: 57, torsoLean: 1, hatTilt: 0.0, hakamaFlare: 0, ribbonWave: 6.1, ribbonTrailX: -5, ribbonTrailY: 11, fLeg: [4, 11, 4, 27], bLeg: [-3, 12, -5, 27], fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13], sheathed: true, electricLevel: 0 }
        ]
      },
      {
        id: 'lightning2',
        name: 'Lightning Attack 2 (Carga)',
        category: 'lightning',
        fps: 12,
        loop: false,
        frames: [
          // Frame 0: Wide grounded stance, katana raised vertically
          { hipX: 46, hipY: 59, torsoLean: 1, hatTilt: -0.1, hakamaFlare: 2, ribbonWave: 0.2, ribbonTrailX: -6, ribbonTrailY: 9, fLeg: [6, 10, 7, 25], bLeg: [-5, 11, -7, 25], fArm: [4, 2, 7, -2], bArm: [-2, 5, 3, 2], sheathed: false, swordAngle: -1.45, swordLen: 35, electricLevel: 1 },
          // Frame 1: Energy accumulation — static pressure fluttering hat & ribbons
          { hipX: 46, hipY: 60, torsoLean: 0, hatTilt: -0.2, hakamaFlare: 3, ribbonWave: 1.2, ribbonTrailX: -9, ribbonTrailY: 4, fLeg: [7, 10, 8, 24], bLeg: [-6, 10, -8, 24], fArm: [4, 1, 7, -3], bArm: [-2, 4, 3, 1], sheathed: false, swordAngle: -1.5, swordLen: 35, electricLevel: 2 },
          // Frame 2: Deep charge compression — dense cyan energy converging
          { hipX: 45, hipY: 62, torsoLean: -1, hatTilt: -0.25, hakamaFlare: 4, ribbonWave: 2.3, ribbonTrailX: -11, ribbonTrailY: 1, fLeg: [8, 9, 9, 22], bLeg: [-7, 9, -9, 22], fArm: [3, 0, 6, -4], bArm: [-2, 4, 2, 0], sheathed: false, swordAngle: -1.55, swordLen: 36, electricLevel: 2 },
          // Frame 3: Peak overload right before release
          { hipX: 45, hipY: 62, torsoLean: -1, hatTilt: -0.3, hakamaFlare: 4, ribbonWave: 3.4, ribbonTrailX: -12, ribbonTrailY: 0, fLeg: [8, 9, 9, 22], bLeg: [-7, 9, -9, 22], fArm: [3, 0, 6, -4], bArm: [-2, 4, 2, 0], sheathed: false, swordAngle: -1.6, swordLen: 36, electricLevel: 2 },
          // Frame 4: Cataclysmic downward/forward lightning cleave!
          { hipX: 51, hipY: 60, torsoLean: 6, hatTilt: 0.4, hakamaFlare: 3, ribbonWave: 4.5, ribbonTrailX: -16, ribbonTrailY: 2, fLeg: [9, 10, 11, 24], bLeg: [-6, 10, -10, 24], fArm: [6, 5, 12, 7], bArm: [-4, 6, -6, 10], sheathed: false, swordAngle: 0.15, swordLen: 37, electricLevel: 2 },
          // Frame 5: Sustained high-voltage storm surge
          { hipX: 51, hipY: 60, torsoLean: 6, hatTilt: 0.4, hakamaFlare: 3, ribbonWave: 5.5, ribbonTrailX: -15, ribbonTrailY: 3, fLeg: [9, 10, 11, 24], bLeg: [-6, 10, -10, 24], fArm: [6, 5, 12, 7], bArm: [-4, 6, -6, 10], sheathed: false, swordAngle: 0.2, swordLen: 37, electricLevel: 2 },
          // Frame 6: Heavy shockwave recoil
          { hipX: 49, hipY: 59, torsoLean: 3, hatTilt: 0.2, hakamaFlare: 2, ribbonWave: 6.4, ribbonTrailX: -12, ribbonTrailY: 6, fLeg: [7, 10, 9, 25], bLeg: [-5, 11, -7, 25], fArm: [5, 7, 9, 10], bArm: [-3, 7, -4, 12], sheathed: false, swordAngle: 0.45, swordLen: 35, electricLevel: 1 },
          // Frame 7: Stabilizing stance, residual cyan embers
          { hipX: 47, hipY: 58, torsoLean: 2, hatTilt: 0.05, hakamaFlare: 1, ribbonWave: 7.2, ribbonTrailX: -8, ribbonTrailY: 9, fLeg: [5, 11, 6, 26], bLeg: [-4, 12, -6, 26], fArm: [3, 8, 6, 12], bArm: [-3, 7, -2, 13], sheathed: false, swordAngle: 0.7, swordLen: 34, electricLevel: 0 },
          // Frame 8: Composed neutral stance
          { hipX: 46, hipY: 57, torsoLean: 1, hatTilt: 0.0, hakamaFlare: 0, ribbonWave: 8.0, ribbonTrailX: -5, ribbonTrailY: 11, fLeg: [4, 11, 4, 27], bLeg: [-3, 12, -5, 27], fArm: [2, 8, 6, 13], bArm: [-3, 7, -1, 13], sheathed: true, electricLevel: 0 }
        ]
      }
    ];

    // Pre-bake all 72 pixel-art frames into crisp right & left canvases + upward aim variant
    const SPRITE_BANK = {};
    const AIM_UP_SPRITES = { right: null, left: null };

    function buildSpriteBank() {
      for (const anim of ANIMATION_SPECS) {
        const rightFrames = [];
        const leftFrames = [];
        for (const framePose of anim.frames) {
          const pb = renderSamuraiFrame(framePose);
          rightFrames.push(pb.toCanvas(false));
          leftFrames.push(pb.toCanvas(true));
        }
        SPRITE_BANK[anim.id] = {
          ...anim,
          right: rightFrames,
          left: leftFrames
        };
      }

      // Dedicated vigilant upward-aiming guard pose when holding W on ground
      const aimUpPb = renderSamuraiFrame({
        hipX: 46,
        hipY: 58,
        torsoLean: 0,
        hatTilt: -0.45,
        aimUp: true,
        ribbonWave: 0.6,
        ribbonTrailX: -5,
        ribbonTrailY: 11,
        fLeg: [5, 11, 5, 26],
        bLeg: [-4, 11, -5, 26],
        fArm: [3, 5, 7, 7],
        bArm: [-2, 6, 1, 11],
        sheathed: true
      });
      AIM_UP_SPRITES.right = aimUpPb.toCanvas(false);
      AIM_UP_SPRITES.left = aimUpPb.toCanvas(true);
    }



  buildSpriteBank();
  const META = ANIMATION_SPECS.map(({ id, name, category, fps, loop, frames }) => ({
    id, name, category, fps, loop, frameCount: frames.length
  }));
  global.RoninCharacterSprites = Object.freeze({
    version: '1.0.0',
    size: SPRITE_SIZE,
    animations: META,
    getAnimation(id) { return SPRITE_BANK[id] || null; },
    getFrame(id, frame = 0, facing = 1) {
      const spec = SPRITE_BANK[id] || SPRITE_BANK.idle;
      const key = facing < 0 ? 'left' : 'right';
      return spec[key][((Math.floor(frame) % spec.frames.length) + spec.frames.length) % spec.frames.length];
    },
    getFrameCount(id) { return SPRITE_BANK[id]?.frames.length || 0; },
    getFPS(id) { return SPRITE_BANK[id]?.fps || 8; },
    isLooping(id) { return Boolean(SPRITE_BANK[id]?.loop); }
  });
})(window);