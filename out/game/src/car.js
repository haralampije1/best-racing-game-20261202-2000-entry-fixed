// Car physics and rendering
import {
  CAR_CONFIG,
  PARTICLE_CONFIG,
  COLORS,
  Z_LAYERS,
} from './config.js';

const RACE_CONFIG = {
  laps: 3,
  aiCount: 3,
  countdownTime: 3,
};

export function createCar(config, isPlayer, track, random) {
  const { maxSpeed, acceleration, brakeForce, driftForce, grip, driftGrip, turnRate, mass } = config;

  // Find starting position on track
  const start = track.startLine;
  const angle = start.angle;
  const perpX = -Math.sin(angle);
  const perpY = Math.cos(angle);

  return {
    // Physics state
    x: start.x + perpX * (track.width * 0.3),
    y: start.y + perpY * (track.width * 0.3),
    vx: 0,
    vy: 0,
    angle: angle,
    angularVel: 0,
    speed: 0,
    maxSpeed,
    acceleration,
    brakeForce,
    driftForce,
    grip,
    driftGrip,
    turnRate,
    mass,

    // State
    isPlayer,
    drifting: false,
    driftTimer: 0,
    boost: 0,

    // Race state
    currentLap: 0,
    nextCheckpoint: 0,
    lapTimes: [],
    lapStartTime: 0,
    finished: false,
    finishTime: 0,
    position: 1,

    // Visual
    color: isPlayer ? COLORS.playerCar : COLORS.aiCar,
    width: 30,
    height: 50,

    // Input (for player)
    input: { up: false, down: false, left: false, right: false, drift: false, brake: false },

    // AI
    aiTargetAngle: 0,
    aiReactionTime: 0,
    aiError: 0,

    reset() {
      this.x = start.x + perpX * (track.width * 0.3);
      this.y = start.y + perpY * (track.width * 0.3);
      this.vx = 0;
      this.vy = 0;
      this.angle = angle;
      this.angularVel = 0;
      this.speed = 0;
      this.drifting = false;
      this.driftTimer = 0;
      this.boost = 0;
      this.currentLap = 0;
      this.nextCheckpoint = 0;
      this.lapTimes = [];
      this.lapStartTime = 0;
      this.finished = false;
      this.finishTime = 0;
      this.position = 1;
      this.input = { up: false, down: false, left: false, right: false, drift: false, brake: false };
    },

    update(dt, track, particles) {
      if (this.finished) return;

      // Handle input
      if (this.isPlayer) {
        this.handlePlayerInput(dt);
      } else {
        this.handleAI(dt, track);
      }

      // Physics
      this.updatePhysics(dt, track, particles);

      // Check checkpoints
      const result = track.checkCheckpoint(this, RACE_CONFIG.laps);
      if (result === 'lap') {
        const now = performance.now() / 1000;
        this.lapTimes.push(now - this.lapStartTime);
        this.lapStartTime = now;
      } else if (result === 'finished') {
        this.finished = true;
        this.finishTime = performance.now() / 1000;
      }
    },

    handlePlayerInput(dt) {
      const { up, down, left, right, drift, brake } = this.input;

      // Acceleration
      if (up) {
        this.boost = Math.min(1, this.boost + dt * 3);
      } else {
        this.boost = Math.max(0, this.boost - dt * 2);
      }

      // Braking
      const braking = brake || down;

      // Steering
      let steerInput = 0;
      if (left) steerInput -= 1;
      if (right) steerInput += 1;

      // Drifting
      const wasDrifting = this.drifting;
      this.drifting = drift && this.speed > this.maxSpeed * 0.3;

      if (this.drifting && !wasDrifting) {
        this.driftTimer = 0;
      }
      if (this.drifting) {
        this.driftTimer += dt;
      } else {
        this.driftTimer = 0;
      }

      // Apply steering
      const currentGrip = this.drifting ? this.driftGrip : this.grip;
      const steerForce = steerInput * this.turnRate * currentGrip;
      this.angularVel += steerForce * dt;

      // Drift angle
      if (this.drifting) {
        this.angularVel += drift * this.driftForce / this.mass * dt * (this.speed / this.maxSpeed);
      }

      // Damp angular velocity
      this.angularVel *= 0.98;
    },

    handleAI(dt, track) {
      // Simple AI: follow track centerline with some error
      const tangent = track.getTangentAt(this.x, this.y);
      const targetAngle = Math.atan2(tangent.y, tangent.x);

      // Add some error for personality
      this.aiError += (Math.random() - 0.5) * 0.1;
      this.aiError *= 0.95;

      let angleDiff = targetAngle - this.angle + this.aiError;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

      const steerInput = Math.max(-1, Math.min(1, angleDiff * 2));

      // Accelerate on straights, brake in turns
      const nextTangent = track.getTangentAt(this.x + Math.cos(this.angle) * 100, this.y + Math.sin(this.angle) * 100);
      const turnSharpness = Math.abs(Math.atan2(nextTangent.y, nextTangent.x) - targetAngle);

      this.input.up = turnSharpness < 0.5;
      this.input.down = turnSharpness > 1.0;
      this.input.left = steerInput < -0.1;
      this.input.right = steerInput > 0.1;
      this.input.drift = turnSharpness > 0.8 && this.speed > 200;
      this.input.brake = turnSharpness > 1.0;
    },

    updatePhysics(dt, track, particles) {
      // Apply acceleration
      if (this.input.up) {
        const thrust = this.acceleration * this.boost;
        this.vx += Math.cos(this.angle) * thrust * dt;
        this.vy += Math.sin(this.angle) * thrust * dt;
      }

      // Apply braking
      if (this.input.brake) {
        const brake = this.brakeForce * dt;
        const speed = Math.hypot(this.vx, this.vy);
        if (speed > brake) {
          this.vx -= (this.vx / speed) * brake;
          this.vy -= (this.vy / speed) * brake;
        } else {
          this.vx = 0;
          this.vy = 0;
        }
      }

      // Apply drift force
      if (this.drifting) {
        const driftDir = this.input.drift ? 1 : -1;
        const driftAccel = this.driftForce * dt / this.mass;
        this.angularVel += driftDir * driftAccel * (this.speed / this.maxSpeed);
      }

      // Update angle
      this.angle += this.angularVel * dt;

      // Apply friction
      const currentGrip = this.drifting ? this.driftGrip : this.grip;
      const friction = 1 - (1 - currentGrip) * dt * 5;
      this.vx *= friction;
      this.vy *= friction;

      // Clamp speed
      const speed = Math.hypot(this.vx, this.vy);
      this.speed = speed;
      if (speed > this.maxSpeed) {
        this.vx = (this.vx / speed) * this.maxSpeed;
        this.vy = (this.vy / speed) * this.maxSpeed;
        this.speed = this.maxSpeed;
      }

      // Update position
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Track collision
      const normal = track.getNormalAt(this.x, this.y);
      const distToCenter = Math.hypot(this.x - track.centerX, this.y - track.centerY);
      const trackOuterRadius = track.outerRadius + track.width;
      const trackInnerRadius = track.innerRadius - track.width;

      if (distToCenter > trackOuterRadius || distToCenter < trackInnerRadius) {
        // Push back onto track
        const toCenterX = (track.centerX - this.x) / distToCenter;
        const toCenterY = (track.centerY - this.y) / distToCenter;
        const targetDist = Math.min(Math.max(distToCenter, trackInnerRadius), trackOuterRadius);
        this.x = track.centerX - toCenterX * targetDist;
        this.y = track.centerY - toCenterY * targetDist;

        // Bounce
        this.vx *= -0.3;
        this.vy *= -0.3;
      }

      // Emit particles when drifting
      if (this.drifting && this.speed > 100 && Math.random() < 0.3) {
        this.emitDriftParticles(particles);
      }

      // Tire marks
      if (this.speed > 50 && (this.input.left || this.input.right)) {
        this.emitTireMark(particles);
      }
    },

    emitDriftParticles(particles) {
      const angle = this.angle + Math.PI;
      const spread = 0.5;
      const particle = {
        x: this.x + Math.cos(angle) * 20,
        y: this.y + Math.sin(angle) * 20,
        vx: Math.cos(angle + (Math.random() - 0.5) * spread) * (30 + Math.random() * 20),
        vy: Math.sin(angle + (Math.random() - 0.5) * spread) * (30 + Math.random() * 20),
        life: PARTICLE_CONFIG.smokeLifetime,
        maxLife: PARTICLE_CONFIG.smokeLifetime,
        color: COLORS.smoke[Math.floor(Math.random() * COLORS.smoke.length)],
        size: 8 + Math.random() * 12,
        type: 'smoke',
      };
      particles.push(particle);
      if (particles.length > PARTICLE_CONFIG.maxParticles) particles.shift();
    },

    emitTireMark(particles) {
      const mark = {
        x: this.x + Math.cos(this.angle) * 15,
        y: this.y + Math.sin(this.angle) * 15,
        angle: this.angle,
        life: PARTICLE_CONFIG.tireMarkLifetime,
        maxLife: PARTICLE_CONFIG.tireMarkLifetime,
        color: COLORS.tireMark,
        type: 'tireMark',
      };
      particles.push(mark);
      if (particles.length > PARTICLE_CONFIG.maxParticles) particles.shift();
    },

    render(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);

      // Car body
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.roundRect(-this.width/2, -this.height/2, this.width, this.height, 8);
      ctx.fill();

      // Car details
      ctx.fillStyle = '#ffffff';
      // Windshield
      ctx.beginPath();
      ctx.roundRect(-this.width/2 + 6, -this.height/2 + 8, this.width - 12, this.height/2 - 8, 4);
      ctx.fill();

      // Taillights
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(-this.width/2 + 4, this.height/2 - 8, 6, 4);
      ctx.fillRect(this.width/2 - 10, this.height/2 - 8, 6, 4);

      // Headlights
      ctx.fillStyle = '#ffffcc';
      ctx.fillRect(-this.width/2 + 4, -this.height/2 + 4, 6, 4);
      ctx.fillRect(this.width/2 - 10, -this.height/2 + 4, 6, 4);

      // Drift indicator
      if (this.drifting) {
        ctx.strokeStyle = '#ffff00';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 35, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    },
  };
}