(function (root) {
  const { getGenreConfig } = root.VibeGenres;
  const { getPalette, hexToRgb } = root.VibePalettes;

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function stepSpring(spring, target, stiffness, damping, dt) {
    const force = (target - spring.pos) * stiffness;
    spring.vel += force * dt;
    spring.vel *= Math.exp(-damping * dt);
    spring.pos += spring.vel * dt;
    return spring.pos;
  }

  function rgbaStr(rgb, alpha) {
    return `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${alpha})`;
  }

  function mixRgb(a, b, t) {
    return {
      r: lerp(a.r, b.r, t),
      g: lerp(a.g, b.g, t),
      b: lerp(a.b, b.b, t),
    };
  }

  class CharacterRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');

      this.cssWidth = 304;
      this.cssHeight = 220;

      this.genreId = 'idle';
      this.paletteId = 'midnight';
      this.albumColorHex = null;
      this.useAlbumGlow = true;

      // Smoothly interpolated accent RGBs
      this.primaryRgb = hexToRgb('#98a6c8');
      this.secondaryRgb = hexToRgb('#7280a6');

      // Spring-damper physics rigs
      this.headY = { pos: 0, vel: 0 };
      this.headTilt = { pos: 0, vel: 0 };
      this.headScaleX = { pos: 1, vel: 0 };
      this.headScaleY = { pos: 1, vel: 0 };
      this.bodyY = { pos: 0, vel: 0 };
      this.shoulderX = { pos: 0, vel: 0 };
      this.hairSwing = { pos: 0, vel: 0 };
      this.ahogeTilt = { pos: 0, vel: 0 };
      this.shadesDrop = { pos: 0, vel: 0 };
      this.petHop = { pos: 0, vel: 0 };

      // Timers & expressive states
      this.time = 0;
      this.idleDuration = 0;
      this.beatSide = 1;
      this.blinkTimer = 2.6;
      this.blinkProgress = 0; // 0 = open, 1 = closed
      this.petTimer = 0;
      this.blushBoost = 0;
      this.hoverGlow = 0;
      this.isHovered = false;
      this.headphoneGlowSmooth = 0.2;

      // Particles
      this.particles = [];
      this.particleSpawnAccum = 0;

      this.resize(this.cssWidth, this.cssHeight);
    }

    resize(cssWidth, cssHeight) {
      this.cssWidth = cssWidth;
      this.cssHeight = cssHeight;
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      this.canvas.width = Math.round(cssWidth * dpr);
      this.canvas.height = Math.round(cssHeight * dpr);
      this.canvas.style.width = `${cssWidth}px`;
      this.canvas.style.height = `${cssHeight}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setGenre(genreId) {
      this.genreId = genreId || 'idle';
    }

    setPalette(paletteId) {
      this.paletteId = paletteId || 'midnight';
    }

    setAlbumColor(hex, useAlbumGlow) {
      this.albumColorHex = hex;
      this.useAlbumGlow = Boolean(useAlbumGlow);
    }

    setHovered(hovered) {
      this.isHovered = Boolean(hovered);
    }

    triggerPet(clientX, clientY) {
      this.petTimer = 1.9;
      this.petHop.vel = -260;
      this.headTilt.vel += (Math.random() > 0.5 ? 1 : -1) * 3.2;
      this.ahogeTilt.vel += 6.5;

      const cx = this.cssWidth * 0.5;
      const cy = this.cssHeight * 0.48;
      for (let i = 0; i < 8; i++) {
        const angle = -Math.PI * 0.85 + (i / 7) * Math.PI * 0.7 + (Math.random() - 0.5) * 0.2;
        const speed = 42 + Math.random() * 55;
        this.particles.push({
          kind: i % 3 === 0 ? 'sparkle' : 'heart',
          x: cx + (Math.random() - 0.5) * 44,
          y: cy - 34 + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 22,
          size: 8 + Math.random() * 6,
          life: 0,
          maxLife: 1.0 + Math.random() * 0.65,
          rot: (Math.random() - 0.5) * 0.5,
          color: i % 2 === 0 ? '#ff6fa8' : '#ffd166',
        });
      }
    }

    isPointOnCharacter(x, y) {
      const cx = this.cssWidth * 0.5;
      const cy = this.cssHeight * 0.53;
      const rx = this.cssWidth * 0.34;
      const ry = this.cssHeight * 0.43;
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      return nx * nx + ny * ny <= 1.0;
    }

    _spawnGenreParticle(cfg, audio) {
      const cx = this.cssWidth * 0.5;
      const cy = this.cssHeight * 0.52;
      const side = Math.random() > 0.5 ? 1 : -1;
      const type = cfg.particleType;

      if (type === 'zzz') {
        if (this.idleDuration < 12) return;
        this.particles.push({
          kind: 'zzz',
          x: cx + 28 + Math.random() * 14,
          y: cy - 42,
          vx: 10 + Math.random() * 8,
          vy: -18 - Math.random() * 10,
          size: 11 + Math.random() * 4,
          life: 0,
          maxLife: 2.2,
          rot: 0,
          color: '#b7c7eb',
        });
        return;
      }

      if (type === 'rings') {
        this.particles.push({
          kind: 'ring',
          x: cx,
          y: cy - 6,
          vx: 0,
          vy: 0,
          size: 46,
          life: 0,
          maxLife: 0.72,
          rot: 0,
          color: rgbaStr(this.primaryRgb, 0.8),
        });
        return;
      }

      if (type === 'lightning') {
        this.particles.push({
          kind: 'lightning',
          x: cx + side * (46 + Math.random() * 28),
          y: cy - 36 + (Math.random() - 0.5) * 48,
          vx: side * (25 + Math.random() * 35),
          vy: -25 - Math.random() * 35,
          size: 11 + Math.random() * 7,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.25,
          rot: (Math.random() - 0.5) * 0.9,
          color: Math.random() > 0.4 ? '#ffbe0b' : '#ff495c',
        });
        return;
      }

      if (type === 'eq') {
        this.particles.push({
          kind: 'eq_shard',
          x: cx + side * (50 + Math.random() * 34),
          y: cy + 20 - Math.random() * 75,
          vx: side * (16 + Math.random() * 20),
          vy: -20 - Math.random() * 26,
          size: 5 + Math.random() * 6,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.35,
          rot: 0,
          color: Math.random() > 0.5 ? '#00f0ff' : '#ff2ef5',
        });
        return;
      }

      if (type === 'petals') {
        this.particles.push({
          kind: 'petal',
          x: cx + (Math.random() - 0.5) * 140,
          y: cy - 78,
          vx: -12 + Math.random() * 24,
          vy: 18 + Math.random() * 14,
          size: 6 + Math.random() * 4,
          life: 0,
          maxLife: 2.6 + Math.random() * 0.9,
          rot: Math.random() * Math.PI * 2,
          color: Math.random() > 0.5 ? '#b8ccff' : '#e0c3ff',
        });
        return;
      }

      if (type === 'bokeh') {
        this.particles.push({
          kind: Math.random() > 0.45 ? 'note' : 'bokeh',
          x: cx + side * (42 + Math.random() * 36),
          y: cy + 10 - Math.random() * 55,
          vx: side * (8 + Math.random() * 12),
          vy: -18 - Math.random() * 16,
          size: 8 + Math.random() * 6,
          life: 0,
          maxLife: 1.8 + Math.random() * 0.8,
          rot: (Math.random() - 0.5) * 0.3,
          color: Math.random() > 0.5 ? '#3ddc97' : '#f6c453',
        });
        return;
      }

      if (type === 'sparkles') {
        this.particles.push({
          kind: Math.random() > 0.25 ? 'sparkle' : 'heart',
          x: cx + side * (42 + Math.random() * 36),
          y: cy - 12 + (Math.random() - 0.5) * 65,
          vx: side * (16 + Math.random() * 22),
          vy: -24 - Math.random() * 24,
          size: 7 + Math.random() * 6,
          life: 0,
          maxLife: 1.1 + Math.random() * 0.55,
          rot: Math.random() * Math.PI,
          color: Math.random() > 0.5 ? '#ff72c6' : '#58e1ff',
        });
        return;
      }

      // Default: floating cozy musical notes (Lo-Fi)
      this.particles.push({
        kind: 'note',
        x: cx + side * (40 + Math.random() * 30),
        y: cy - 15 + (Math.random() - 0.5) * 40,
        vx: side * (10 + Math.random() * 12),
        vy: -22 - Math.random() * 16,
        size: 11 + Math.random() * 4,
        life: 0,
        maxLife: 1.7 + Math.random() * 0.7,
        rot: (Math.random() - 0.5) * 0.35,
        color: Math.random() > 0.4 ? '#ffb870' : '#ffd8a8',
      });
    }

    update(dtSec, audio) {
      const dt = Math.min(0.05, Math.max(0.001, dtSec));
      this.time += dt;

      const cfg = getGenreConfig(this.genreId);
      const isIdle = this.genreId === 'idle';

      if (isIdle) {
        this.idleDuration += dt;
      } else {
        this.idleDuration = 0;
      }

      // Smoothly transition primary/secondary glow colors
      let targetPrimary = hexToRgb(cfg.primaryColor);
      const targetSecondary = hexToRgb(cfg.secondaryColor);
      if (this.useAlbumGlow && this.albumColorHex && !isIdle) {
        const albumRgb = hexToRgb(this.albumColorHex);
        targetPrimary = mixRgb(targetPrimary, albumRgb, 0.45);
      }
      const colorRate = Math.min(1, dt * 4.5);
      this.primaryRgb = mixRgb(this.primaryRgb, targetPrimary, colorRate);
      this.secondaryRgb = mixRgb(this.secondaryRgb, targetSecondary, colorRate);

      // Hover & Pet state timers
      this.hoverGlow = lerp(this.hoverGlow, this.isHovered ? 1 : 0, Math.min(1, dt * 8));
      if (this.petTimer > 0) {
        this.petTimer = Math.max(0, this.petTimer - dt);
      }
      const targetBlush = this.petTimer > 0 ? 1 : this.genreId === 'pop' ? 0.55 : this.genreId === 'lofi' ? 0.35 : 0.2;
      this.blushBoost = lerp(this.blushBoost, targetBlush, Math.min(1, dt * 6));

      // Natural blinking
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkTimer = 2.6 + Math.random() * 3.1;
        this.blinkProgress = 1;
      } else if (this.blinkProgress > 0) {
        this.blinkProgress = Math.max(0, this.blinkProgress - dt * 6.5);
      }

      // Beat impulse injection
      const energy = audio.energy || 0;
      const bass = audio.bass || 0;
      const beatPulse = audio.beatPulse || 0;
      this.headphoneGlowSmooth = lerp(
        this.headphoneGlowSmooth,
        isIdle ? 0.22 + 0.1 * Math.sin(this.time * 1.6) : 0.45 + bass * 0.55 + beatPulse * 0.35,
        Math.min(1, dt * 12)
      );

      if (audio.isBeat && !isIdle) {
        this.beatSide = -this.beatSide;
        const punch = 0.55 + bass * 0.85;
        this.headY.vel += cfg.headBobAmp * 26 * punch;
        this.bodyY.vel += cfg.headBobAmp * 11 * punch;
        this.headTilt.vel += this.beatSide * cfg.headTiltAmp * 16 * punch;
        this.shoulderX.vel += this.beatSide * cfg.bodySwayAmp * 14 * punch;
        this.hairSwing.vel -= this.beatSide * (cfg.headTiltAmp * 24 + 1.8) * punch;
        this.ahogeTilt.vel += this.beatSide * 8.5 * punch;

        // Subtle squash-and-stretch on punchy beats
        const squash = (this.genreId === 'rock' || this.genreId === 'edm' || this.genreId === 'hiphop') ? 0.065 : 0.032;
        this.headScaleX.vel += squash * 22 * punch;
        this.headScaleY.vel -= squash * 22 * punch;

        if (this.genreId === 'hiphop') {
          this.shadesDrop.vel += 44 * punch;
        }

        // Spawn beat-synchronized particles
        if (this.genreId === 'hiphop' || this.genreId === 'rock' || this.genreId === 'edm') {
          this._spawnGenreParticle(cfg, audio);
        }
      }

      // Continuous genre-tuned sway targets
      const swaySpeed = (cfg.defaultBpm / 60) * Math.PI;
      const idleBreath = Math.sin(this.time * 2.1);
      const targetHeadY = isIdle
        ? idleBreath * 1.8
        : Math.sin(this.time * swaySpeed * 2) * cfg.headBobAmp * (0.28 + energy * 0.45);
      const targetHeadTilt = isIdle
        ? Math.sin(this.time * 0.9) * 0.035
        : Math.sin(this.time * swaySpeed) * cfg.headTiltAmp * (0.45 + energy * 0.55);
      const targetShoulderX = isIdle
        ? 0
        : Math.sin(this.time * swaySpeed) * cfg.bodySwayAmp * (0.4 + energy * 0.55);
      const targetBodyY = isIdle ? idleBreath * 1.4 : targetHeadY * 0.42;

      stepSpring(this.headY, targetHeadY, cfg.bounceStiffness, cfg.bounceDamping, dt);
      stepSpring(this.headTilt, targetHeadTilt, cfg.bounceStiffness * 0.85, cfg.bounceDamping * 0.9, dt);
      stepSpring(this.headScaleX, 1, 260, 18, dt);
      stepSpring(this.headScaleY, 1, 260, 18, dt);
      stepSpring(this.bodyY, targetBodyY, cfg.bounceStiffness * 0.9, cfg.bounceDamping, dt);
      stepSpring(this.shoulderX, targetShoulderX, 130, 13, dt);
      stepSpring(this.hairSwing, -this.headTilt.pos * 1.35, 110, 9.5, dt);
      stepSpring(this.ahogeTilt, -this.headTilt.pos * 1.9 + Math.sin(this.time * 4.5) * 0.14, 150, 8.5, dt);
      stepSpring(this.shadesDrop, 0, 220, 14, dt);
      stepSpring(this.petHop, 0, 280, 14, dt);

      // Ambient particle spawning
      const spawnRate = isIdle
        ? 0.65
        : this.genreId === 'rock' || this.genreId === 'edm'
          ? 3.8
          : this.genreId === 'pop'
            ? 2.8
            : 1.5;
      this.particleSpawnAccum += dt * spawnRate;
      if (this.particleSpawnAccum >= 1) {
        this.particleSpawnAccum = 0;
        if (this.particles.length < 28) {
          this._spawnGenreParticle(cfg, audio);
        }
      }

      // Advance particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'petal') {
          p.x += Math.sin(this.time * 3 + i) * 14 * dt;
          p.rot += 1.4 * dt;
        } else if (p.kind === 'ring') {
          p.size += 115 * dt;
        } else if (p.kind === 'heart') {
          p.vy -= 12 * dt;
        }
      }
    }

    render(audio) {
      const ctx = this.ctx;
      const w = this.cssWidth;
      const h = this.cssHeight;
      ctx.clearRect(0, 0, w, h);

      const cfg = getGenreConfig(this.genreId);
      const pal = getPalette(this.paletteId);
      const scale = Math.min(w / 304, h / 220);

      const cx = w * 0.5;
      const baseY = h * 0.64;

      // 1. Soft Ambient Aura behind character
      this._drawAmbientAura(ctx, cx, baseY - 18 * scale, scale, audio);

      // 2. Back Particles (rings / bokeh)
      this._drawParticles(ctx, true);

      // Character transform space (normalized to 304x220 reference coordinates)
      ctx.save();
      ctx.translate(cx + this.shoulderX.pos * scale, baseY + (this.bodyY.pos + this.petHop.pos * 0.14) * scale);
      ctx.scale(scale, scale);

      // Subtle floating drop shadow under hoodie
      ctx.save();
      ctx.fillStyle = 'rgba(10, 10, 24, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 62, 50, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3. Back Hair Layer (follows head tilt & hair swing)
      ctx.save();
      ctx.translate(0, -34 + this.headY.pos * 0.78);
      ctx.rotate(this.headTilt.pos + this.hairSwing.pos * 0.22);
      this._drawBackHair(ctx, pal);
      ctx.restore();

      // 4. Cozy Oversized Hoodie Torso & Hands
      this._drawHoodieBody(ctx, pal, cfg, audio);

      // 5. Head Group (Head + Face + Front Hair + Oversized Headphones)
      ctx.save();
      ctx.translate(0, -34 + this.headY.pos);
      ctx.rotate(this.headTilt.pos);
      ctx.scale(this.headScaleX.pos, this.headScaleY.pos);

      this._drawHeadBase(ctx, pal);
      this._drawFace(ctx, pal, cfg, audio);
      this._drawFrontHair(ctx, pal);
      this._drawHeadphones(ctx, pal, cfg, audio);

      // Genre Props (Sunglasses / Cyber Visor over bangs/eyes cleanly)
      if (cfg.prop === 'shades' && this.petTimer <= 0) {
        this._drawSunglasses(ctx, audio);
      } else if (cfg.prop === 'visor' && this.petTimer <= 0) {
        this._drawCyberVisor(ctx, audio);
      }

      ctx.restore();
      ctx.restore();

      // 6. Foreground Particles (notes, sparkles, lightning, petals, zzz, pet hearts)
      this._drawParticles(ctx, false);
    }

    _drawAmbientAura(ctx, cx, cy, scale, audio) {
      const pulse = 1 + (audio.bass || 0) * 0.18 + (audio.beatPulse || 0) * 0.14 + this.hoverGlow * 0.08;
      const radius = 92 * scale * pulse;
      const grad = ctx.createRadialGradient(cx, cy, 8 * scale, cx, cy, radius);
      const alpha = this.genreId === 'idle' ? 0.22 : 0.36 + (audio.energy || 0) * 0.22;
      grad.addColorStop(0, rgbaStr(this.primaryRgb, alpha));
      grad.addColorStop(0.55, rgbaStr(this.secondaryRgb, alpha * 0.35));
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // EDM concentric subtle equalizer halo
      if (this.genreId === 'edm' && audio.spectrum12) {
        const bars = audio.spectrum12;
        ctx.strokeStyle = rgbaStr(this.primaryRgb, 0.55);
        ctx.lineWidth = 2.4 * scale;
        ctx.lineCap = 'round';
        for (let i = 0; i < 24; i++) {
          const angle = (i / 24) * Math.PI * 2 - Math.PI / 2 + this.time * 0.5;
          const val = bars[i % 12] || 0;
          const r1 = 66 * scale;
          const r2 = (68 + val * 18) * scale;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
          ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    _drawBackHair(ctx, pal) {
      ctx.save();
      ctx.fillStyle = pal.hairShadow;
      ctx.beginPath();
      ctx.moveTo(-46, -12);
      ctx.bezierCurveTo(-56, 20, -54, 52, -38, 66);
      ctx.quadraticCurveTo(0, 74, 38, 66);
      ctx.bezierCurveTo(54, 52, 56, 20, 46, -12);
      ctx.bezierCurveTo(42, -52, -42, -52, -46, -12);
      ctx.closePath();
      ctx.fill();

      // Inner hair depth
      ctx.fillStyle = pal.hairMain;
      ctx.beginPath();
      ctx.ellipse(0, 12, 46, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawHoodieBody(ctx, pal, cfg, audio) {
      ctx.save();
      // Neck
      ctx.fillStyle = pal.skinShadow;
      ctx.beginPath();
      ctx.roundRect(-8, -4, 16, 16, 6);
      ctx.fill();

      // Main oversized hoodie silhouette
      const bodyGrad = ctx.createLinearGradient(0, 4, 0, 62);
      bodyGrad.addColorStop(0, pal.hoodieMain);
      bodyGrad.addColorStop(1, pal.hoodieShadow);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(-36, 14);
      ctx.bezierCurveTo(-48, 22, -50, 48, -42, 60);
      ctx.quadraticCurveTo(0, 66, 42, 60);
      ctx.bezierCurveTo(50, 48, 48, 22, 36, 14);
      ctx.quadraticCurveTo(0, 4, -36, 14);
      ctx.closePath();
      ctx.fill();

      // Hoodie collar rim
      ctx.fillStyle = pal.hoodieShadow;
      ctx.beginPath();
      ctx.ellipse(0, 15, 28, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = pal.hoodieAccent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 12, 23, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();

      // Accent chest stripe / emblem glow
      ctx.fillStyle = rgbaStr(this.primaryRgb, 0.25);
      ctx.beginPath();
      ctx.roundRect(-16, 36, 32, 12, 6);
      ctx.fill();

      // Swaying hoodie drawstrings
      const swing = this.shoulderX.pos * 0.55;
      ctx.strokeStyle = pal.hoodieAccent;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(-8, 22);
      ctx.quadraticCurveTo(-11 + swing * 0.6, 34, -9 + swing, 44);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(8, 22);
      ctx.quadraticCurveTo(11 + swing * 0.6, 34, 9 + swing, 44);
      ctx.stroke();

      // Drawstring aglet tips
      ctx.fillStyle = rgbaStr(this.primaryRgb, 0.9);
      ctx.beginPath();
      ctx.arc(-9 + swing, 45, 2.5, 0, Math.PI * 2);
      ctx.arc(9 + swing, 45, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Cute chibi sleeves / hands based on genre
      const beatLift = (audio.beatPulse || 0) * 6;
      if (cfg.prop === 'rock_hand') {
        // Pumping right rock-on sleeve & hand
        ctx.save();
        ctx.translate(42, 34 - beatLift * 1.4);
        ctx.rotate(0.2 + Math.sin(this.time * 12) * 0.15);
        ctx.fillStyle = pal.hoodieMain;
        ctx.beginPath();
        ctx.ellipse(0, 8, 10, 12, -0.2, 0, Math.PI * 2);
        ctx.fill();
        // Cute chibi rock horns hand
        ctx.fillStyle = pal.skin;
        ctx.beginPath();
        ctx.arc(0, -4, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = pal.skin;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4, -7);
        ctx.lineTo(-6, -16);
        ctx.moveTo(4, -7);
        ctx.lineTo(6, -16);
        ctx.stroke();
        ctx.restore();
      } else if (cfg.prop === 'cozy_hand') {
        // Cozy tucked oversized sleeves
        ctx.fillStyle = pal.hoodieMain;
        ctx.strokeStyle = pal.hoodieShadow;
        ctx.lineWidth = 1.6;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(side * 24, 48 - beatLift * 0.3, 12, 8.5, side * 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Rhythmic bouncing chibi paws/sleeves
        ctx.fillStyle = pal.hoodieMain;
        for (const side of [-1, 1]) {
          const offset = side === 1 ? beatLift * 0.7 : beatLift * 0.4;
          ctx.beginPath();
          ctx.ellipse(side * 34, 45 - offset, 11, 9, side * 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pal.skin;
          ctx.beginPath();
          ctx.arc(side * 32, 41 - offset, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pal.hoodieMain;
        }
      }

      ctx.restore();
    }

    _drawHeadBase(ctx, pal) {
      ctx.save();
      // Subtle ears peeking under headphones
      ctx.fillStyle = pal.skinShadow;
      ctx.beginPath();
      ctx.ellipse(-42, 6, 7, 10, -0.15, 0, Math.PI * 2);
      ctx.ellipse(42, 6, 7, 10, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Soft chibi face contour (rounded anime cheeks + gentle chin)
      const faceGrad = ctx.createLinearGradient(0, -40, 0, 38);
      faceGrad.addColorStop(0, pal.skin);
      faceGrad.addColorStop(0.82, pal.skin);
      faceGrad.addColorStop(1, pal.skinShadow);
      ctx.fillStyle = faceGrad;

      ctx.beginPath();
      ctx.moveTo(-40, -6);
      ctx.bezierCurveTo(-42, -38, -24, -46, 0, -46);
      ctx.bezierCurveTo(24, -46, 42, -38, 40, -6);
      ctx.bezierCurveTo(40, 18, 28, 34, 0, 36);
      ctx.bezierCurveTo(-28, 34, -40, 18, -40, -6);
      ctx.closePath();
      ctx.fill();

      // Subtle chin outline
      ctx.strokeStyle = 'rgba(70, 42, 36, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Cheek blush ovals
      const blushAlpha = Math.min(0.88, 0.32 + this.blushBoost * 0.55);
      ctx.save();
      ctx.globalAlpha = blushAlpha;
      ctx.fillStyle = pal.blush;
      ctx.beginPath();
      ctx.ellipse(-24, 15, 9, 5, -0.1, 0, Math.PI * 2);
      ctx.ellipse(24, 15, 9, 5, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    _drawFace(ctx, pal, cfg, audio) {
      ctx.save();
      const isPetting = this.petTimer > 0;
      const isSleepy = this.genreId === 'idle' && this.idleDuration >= 12;
      const isBlinking = this.blinkProgress > 0.35;

      // Tiny cute nose dot
      ctx.fillStyle = 'rgba(130, 80, 68, 0.38)';
      ctx.beginPath();
      ctx.arc(0, 11, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // --- EYES ---
      if (isPetting) {
        // Super happy squeezed ^ ^ eyes
        ctx.strokeStyle = '#332436';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(side * 16, 6, 7.5, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
      } else if (isSleepy || cfg.eyeStyle === 'serene') {
        // Peaceful closed curved U/smiling eyes
        ctx.strokeStyle = '#332436';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(side * 16, 4, 7.5, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        }
      } else if (cfg.eyeStyle === 'cozy') {
        // Warm happy relaxed arches
        ctx.strokeStyle = '#332436';
        ctx.lineWidth = 2.8;
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(side * 16, 7, 7.2, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }
      } else if (cfg.eyeStyle === 'fierce' && (audio.beatPulse || 0) > 0.55) {
        // Hyped > < rock eyes on heavy beats!
        ctx.strokeStyle = '#2d1c2e';
        ctx.lineWidth = 3.1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Left >
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(-11, 5);
        ctx.lineTo(-22, 10);
        ctx.stroke();
        // Right <
        ctx.beginPath();
        ctx.moveTo(22, 0);
        ctx.lineTo(11, 5);
        ctx.lineTo(22, 10);
        ctx.stroke();
      } else if (isBlinking) {
        // Natural blink line
        ctx.strokeStyle = '#332436';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * 9, 5);
          ctx.quadraticCurveTo(side * 16, 7, side * 23, 5);
          ctx.stroke();
        }
      } else {
        // Detailed glossy anime eyes
        const eyeH = cfg.eyeStyle === 'cool' ? 6.8 : cfg.eyeStyle === 'sparkle' ? 10.2 : 9.2;
        const eyeW = 7.4;

        for (const side of [-1, 1]) {
          const ex = side * 16;
          const ey = 4;

          // Sclera
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(ex, ey, eyeW, eyeH, 0, 0, Math.PI * 2);
          ctx.fill();

          // Iris gradient
          const irisGrad = ctx.createLinearGradient(ex, ey - eyeH, ex, ey + eyeH);
          irisGrad.addColorStop(0, pal.eyeDeep);
          irisGrad.addColorStop(0.55, pal.eyeIris);
          irisGrad.addColorStop(1, rgbaStr(this.primaryRgb, 0.9));
          ctx.fillStyle = irisGrad;
          ctx.beginPath();
          ctx.ellipse(ex, ey + 0.6, eyeW * 0.78, eyeH * 0.82, 0, 0, Math.PI * 2);
          ctx.fill();

          // Pupil
          ctx.fillStyle = '#1b1426';
          ctx.beginPath();
          ctx.ellipse(ex, ey + 1.2, eyeW * 0.36, eyeH * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();

          // Crisp anime highlights
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex - 2.3, ey - 2.6, 2.3, 0, Math.PI * 2);
          ctx.arc(ex + 2.4, ey + 2.6, 1.2, 0, Math.PI * 2);
          ctx.fill();

          // Pop star twinkle inside iris
          if (cfg.eyeStyle === 'sparkle') {
            ctx.fillStyle = '#fff3b0';
            this._drawFourPointStar(ctx, ex + 2.2, ey - 1.5, 2.8);
          }

          // Upper lash line
          ctx.strokeStyle = '#261b2e';
          ctx.lineWidth = 2.7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(ex, ey + 1, eyeW + 0.8, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();

          // Half-lid for Hip-Hop cool mood
          if (cfg.eyeStyle === 'cool') {
            ctx.fillStyle = pal.skin;
            ctx.fillRect(ex - 9, ey - 11, 18, 7.5);
            ctx.strokeStyle = '#261b2e';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(ex - 8, ey - 3.5);
            ctx.lineTo(ex + 8, ey - 3.5);
            ctx.stroke();
          }
        }
      }

      // Eyebrows
      ctx.strokeStyle = pal.hairShadow;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        if (cfg.eyeStyle === 'fierce' && !isPetting) {
          ctx.moveTo(side * 10, -8);
          ctx.lineTo(side * 22, -12);
        } else if (cfg.eyeStyle === 'soulful' && !isPetting) {
          ctx.moveTo(side * 10, -11);
          ctx.lineTo(side * 22, -8);
        } else {
          ctx.moveTo(side * 11, -10);
          ctx.quadraticCurveTo(side * 16, -12.5, side * 22, -10);
        }
        ctx.stroke();
      }

      // --- MOUTH ---
      const mids = audio.mids || 0;
      ctx.strokeStyle = '#52313b';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';

      if (isPetting) {
        // Joyful cat/chibi happy smile
        ctx.fillStyle = '#ff7b9c';
        ctx.beginPath();
        ctx.arc(0, 19, 6.2, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (isSleepy) {
        // Tiny sleepy 'o' mouth
        ctx.fillStyle = '#d98a96';
        ctx.beginPath();
        ctx.ellipse(0, 21, 2.8, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (cfg.mouthStyle === 'hype_sing') {
        // Dynamic singing mouth driven by audio mids
        const openH = 4.5 + mids * 6.5;
        ctx.fillStyle = '#c43e5b';
        ctx.beginPath();
        ctx.ellipse(0, 21, 7, openH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff8fa3';
        ctx.beginPath();
        ctx.ellipse(0, 21 + openH * 0.45, 4.5, openH * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (cfg.mouthStyle === 'happy_open' || cfg.mouthStyle === 'grin') {
        const open = 3.8 + mids * 3.5;
        ctx.fillStyle = '#e0607e';
        ctx.beginPath();
        ctx.moveTo(-6.5, 19);
        ctx.quadraticCurveTo(0, 19.5, 6.5, 19);
        ctx.quadraticCurveTo(0, 20 + open * 1.9, -6.5, 19);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (cfg.mouthStyle === 'smirk') {
        ctx.beginPath();
        ctx.moveTo(-5, 21);
        ctx.quadraticCurveTo(2, 22, 7.5, 18.5);
        ctx.stroke();
      } else if (cfg.mouthStyle === 'neutral' || cfg.mouthStyle === 'gentle') {
        ctx.beginPath();
        ctx.moveTo(-4, 21);
        ctx.quadraticCurveTo(0, 22.8, 4, 21);
        ctx.stroke();
      } else {
        // Cozy warm smile
        ctx.beginPath();
        ctx.arc(0, 18.5, 5.5, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawFrontHair(ctx, pal) {
      ctx.save();
      // Main crown & bangs
      ctx.fillStyle = pal.hairMain;
      ctx.beginPath();
      ctx.moveTo(-44, -8);
      ctx.bezierCurveTo(-46, -48, -22, -56, 0, -56);
      ctx.bezierCurveTo(22, -56, 46, -48, 44, -8);
      // Right side lock
      ctx.bezierCurveTo(46, 10, 42, 26, 36, 32);
      ctx.bezierCurveTo(38, 14, 37, -2, 32, -12);
      // Swept anime bangs across forehead
      ctx.lineTo(24, -2);
      ctx.lineTo(19, -18);
      ctx.lineTo(8, -3);
      ctx.lineTo(1, -20);
      ctx.lineTo(-9, -4);
      ctx.lineTo(-17, -19);
      ctx.lineTo(-27, -3);
      ctx.lineTo(-32, -12);
      // Left side lock
      ctx.bezierCurveTo(-37, -2, -38, 14, -36, 32);
      ctx.bezierCurveTo(-42, 26, -46, 10, -44, -8);
      ctx.closePath();
      ctx.fill();

      // Subtle hair cel highlight band
      ctx.strokeStyle = pal.hairHighlight;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(0, -24, 28, Math.PI * 1.18, Math.PI * 1.44);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -24, 28, Math.PI * 1.56, Math.PI * 1.78);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Expressive bouncing ahoge hair tuft on crown!
      ctx.save();
      ctx.translate(2, -53);
      ctx.rotate(this.ahogeTilt.pos);
      ctx.strokeStyle = pal.hairMain;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.bezierCurveTo(-4, -14, 14, -18, 16, -6);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    _drawHeadphones(ctx, pal, cfg, audio) {
      ctx.save();
      const glow = this.headphoneGlowSmooth;
      const bassExpand = (audio.bass || 0) * 1.8;

      // Overhead padded headband arch
      ctx.strokeStyle = pal.headphoneBand;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -6, 48.5, Math.PI * 1.07, Math.PI * 1.93);
      ctx.stroke();

      // Inner headband accent line
      ctx.strokeStyle = rgbaStr(this.primaryRgb, 0.35 + glow * 0.45);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -6, 48.5, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();

      // Left & Right Oversized Studio Earcups
      for (const side of [-1, 1]) {
        const cx = side * 46;
        const cy = 4;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(side * 0.08);

        // Soft ear cushion resting against head
        ctx.fillStyle = pal.headphoneCushion;
        ctx.beginPath();
        ctx.roundRect(side === -1 ? -4 : -8, -19, 12, 38, 6);
        ctx.fill();

        // Outer chunky headphone shell
        ctx.fillStyle = pal.headphoneShell;
        ctx.beginPath();
        ctx.ellipse(side * 5, 0, 12 + bassExpand * 0.5, 21 + bassExpand * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Glowing LED ring on earcup
        ctx.save();
        ctx.shadowColor = rgbaStr(this.primaryRgb, 0.95);
        ctx.shadowBlur = 10 * glow;
        ctx.strokeStyle = rgbaStr(this.primaryRgb, 0.55 + glow * 0.45);
        ctx.lineWidth = 2.8 + bassExpand * 0.4;
        ctx.beginPath();
        ctx.ellipse(side * 6, 0, 6.8, 13.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Inner glossy core dot
        ctx.fillStyle = rgbaStr(this.secondaryRgb, 0.45 + glow * 0.4);
        ctx.beginPath();
        ctx.ellipse(side * 6.5, 0, 3, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      ctx.restore();
    }

    _drawSunglasses(ctx, audio) {
      ctx.save();
      const drop = Math.max(-2, Math.min(5, this.shadesDrop.pos * 0.08));
      ctx.translate(0, 3 + drop);

      // Sleek dark streetwear shades with gold/purple accent rim
      ctx.fillStyle = 'rgba(16, 12, 28, 0.92)';
      ctx.strokeStyle = rgbaStr(this.secondaryRgb, 0.95);
      ctx.lineWidth = 1.9;

      // Left lens
      ctx.beginPath();
      ctx.roundRect(-29, -5, 24, 13, [3, 3, 7, 7]);
      ctx.fill();
      ctx.stroke();

      // Right lens
      ctx.beginPath();
      ctx.roundRect(5, -5, 24, 13, [3, 3, 7, 7]);
      ctx.fill();
      ctx.stroke();

      // Bridge
      ctx.beginPath();
      ctx.moveTo(-5, -1);
      ctx.lineTo(5, -1);
      ctx.stroke();

      // Animated diagonal lens sheen
      const sheenX = ((this.time * 28) % 36) - 18;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-22 + sheenX * 0.3, -3);
      ctx.lineTo(-16 + sheenX * 0.3, 6);
      ctx.moveTo(12 + sheenX * 0.3, -3);
      ctx.lineTo(18 + sheenX * 0.3, 6);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    _drawCyberVisor(ctx, audio) {
      ctx.save();
      ctx.translate(0, 3);

      // Glowing curved cyber visor
      ctx.save();
      ctx.shadowColor = rgbaStr(this.primaryRgb, 0.95);
      ctx.shadowBlur = 12;
      ctx.fillStyle = 'rgba(8, 16, 30, 0.88)';
      ctx.strokeStyle = rgbaStr(this.primaryRgb, 0.95);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-30, -6, 60, 15, 7);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Live mini waveform inside visor
      const bars = audio.spectrum12 || [];
      ctx.strokeStyle = rgbaStr(this.secondaryRgb, 0.95);
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const vx = -24 + (i / 11) * 48;
        const amp = (bars[i] || 0.2) * 5.2 * (i % 2 === 0 ? 1 : -1);
        const vy = 1.5 + amp;
        if (i === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.stroke();

      ctx.restore();
    }

    _drawFourPointStar(ctx, x, y, r) {
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.quadraticCurveTo(x, y, x, y + r);
      ctx.quadraticCurveTo(x, y, x - r, y);
      ctx.quadraticCurveTo(x, y, x, y - r);
      ctx.closePath();
      ctx.fill();
    }

    _drawParticles(ctx, backOnly) {
      for (const p of this.particles) {
        const isBack = p.kind === 'ring' || p.kind === 'bokeh';
        if (isBack !== backOnly) continue;

        const t = p.life / p.maxLife;
        const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);

        if (p.kind === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, 3.2 * (1 - t));
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === 'bokeh') {
          ctx.fillStyle = p.color;
          ctx.globalAlpha *= 0.45;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'note') {
          ctx.fillStyle = p.color;
          ctx.font = `700 ${Math.round(p.size)}px "Segoe UI Symbol", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.size > 13 ? '♫' : '♪', 0, 0);
        } else if (p.kind === 'zzz') {
          ctx.fillStyle = p.color;
          ctx.font = `700 ${Math.round(p.size * (0.85 + t * 0.45))}px "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('z', 0, 0);
        } else if (p.kind === 'sparkle') {
          ctx.fillStyle = p.color;
          this._drawFourPointStar(ctx, 0, 0, p.size * (1 - t * 0.35));
        } else if (p.kind === 'heart') {
          const s = p.size * 0.55;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.7);
          ctx.bezierCurveTo(-s * 1.4, -s * 0.3, -s * 0.8, -s * 1.4, 0, -s * 0.5);
          ctx.bezierCurveTo(s * 0.8, -s * 1.4, s * 1.4, -s * 0.3, 0, s * 0.7);
          ctx.fill();
        } else if (p.kind === 'lightning') {
          const s = p.size;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(2, -s);
          ctx.lineTo(-s * 0.45, 0);
          ctx.lineTo(1, 0);
          ctx.lineTo(-2, s);
          ctx.lineTo(s * 0.5, -1);
          ctx.lineTo(0, -1);
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'eq_shard') {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.4, -p.size, p.size * 0.8, p.size * 2);
        } else if (p.kind === 'petal') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }
  }

  root.VibeCharacterRenderer = CharacterRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
