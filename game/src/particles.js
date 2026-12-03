// Particle system
import { PARTICLE_CONFIG, COLORS } from './config.js';

export function createParticleSystem() {
  return {
    particles: [],

    add(particle) {
      this.particles.push(particle);
      if (this.particles.length > PARTICLE_CONFIG.maxParticles) {
        this.particles.shift();
      }
    },

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }

        if (p.type === 'smoke') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.98;
          p.vy *= 0.98;
          p.vy -= 10 * dt; // slight rise
        }
      }
    },

    render(ctx) {
      // Render tire marks first (behind smoke)
      for (const p of this.particles) {
        if (p.type === 'tireMark') {
          const alpha = p.life / p.maxLife;
          ctx.globalAlpha = alpha * 0.5;
          ctx.fillStyle = p.color;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillRect(-8, -2, 16, 4);
          ctx.restore();
        }
      }

      // Render smoke
      for (const p of this.particles) {
        if (p.type === 'smoke') {
          const alpha = p.life / p.maxLife;
          ctx.globalAlpha = alpha * 0.7;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - alpha * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    },

    clear() {
      this.particles = [];
    },
  };
}