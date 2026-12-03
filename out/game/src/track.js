// Track generation and rendering
import {
  CANVAS_W, CANVAS_H,
  TRACK_CONFIG,
  COLORS,
  Z_LAYERS,
} from './config.js';

export function createTrack(random) {
  const { width, innerRadius, outerRadius, segments, checkpointRadius } = TRACK_CONFIG;
  const centerX = CANVAS_W / 2;
  const centerY = CANVAS_H / 2;

  // Generate track centerline as a figure-8 with variations
  const points = [];
  for (let i = 0; i < segments; i++) {
    const t = i / segments;
    const angle = t * Math.PI * 2;

    // Figure-8 pattern with some noise for character
    const lobe = Math.sin(angle * 2);
    const radius = innerRadius + (outerRadius - innerRadius) * (0.5 + 0.3 * lobe);
    const noise = (random.next() - 0.5) * 20;

    const x = centerX + (radius + noise) * Math.cos(angle);
    const y = centerY + (radius + noise) * Math.sin(angle) * 0.7;

    points.push({ x, y, angle });
  }

  // Compute tangents and normals
  for (let i = 0; i < segments; i++) {
    const prev = points[(i - 1 + segments) % segments];
    const next = points[(i + 1) % segments];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / len;
    points[i].ty = dy / len;
    points[i].nx = -points[i].ty;
    points[i].ny = points[i].tx;
  }

  // Checkpoints along the track (evenly spaced)
  const checkpointCount = 8;
  const checkpoints = [];
  for (let i = 0; i < checkpointCount; i++) {
    const idx = Math.floor(i * segments / checkpointCount);
    const p = points[idx];
    checkpoints.push({
      x: p.x,
      y: p.y,
      radius: checkpointRadius,
      index: i,
      passed: false,
    });
  }

  // Start/finish line at first checkpoint
  const startLine = { ...checkpoints[0] };
  startLine.isFinish = true;
  startLine.lapTrigger = false;

  return {
    points,
    segments,
    checkpoints,
    startLine,
    centerX,
    centerY,
    width,
    innerRadius,
    outerRadius,

    // Check if point is on track
    isOnTrack(x, y) {
      // Find nearest track segment
      let minDist = Infinity;
      for (const p of this.points) {
        const dx = x - p.x;
        const dy = y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) minDist = dist;
      }
      return minDist < this.width;
    },

    // Get track normal at position (for collision)
    getNormalAt(x, y) {
      let minDist = Infinity;
      let bestNormal = { x: 0, y: 1 };
      for (const p of this.points) {
        const dx = x - p.x;
        const dy = y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) {
          minDist = dist;
          bestNormal = { x: p.nx, y: p.ny };
        }
      }
      return bestNormal;
    },

    // Get track tangent at position (for AI)
    getTangentAt(x, y) {
      let minDist = Infinity;
      let bestTangent = { x: 1, y: 0 };
      for (const p of this.points) {
        const dx = x - p.x;
        const dy = y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) {
          minDist = dist;
          bestTangent = { x: p.tx, y: p.ty };
        }
      }
      return bestTangent;
    },

    // Check checkpoint passage
    checkCheckpoint(car, lap) {
      const nextCp = this.checkpoints[(car.nextCheckpoint) % this.checkpoints.length];
      const dx = car.x - nextCp.x;
      const dy = car.y - nextCp.y;
      const dist = Math.hypot(dx, dy);

      if (dist < nextCp.radius) {
        car.nextCheckpoint++;
        if (car.nextCheckpoint >= this.checkpoints.length) {
          car.nextCheckpoint = 0;
          car.currentLap++;
          if (car.currentLap > lap) {
            return 'finished';
          }
          return 'lap';
        }
        return 'checkpoint';
      }
      return null;
    },

    // Render the track
    render(ctx) {
      // Draw grass background
      ctx.fillStyle = COLORS.grass;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Draw grass pattern
      ctx.fillStyle = COLORS.grassDark;
      for (let i = 0; i < 50; i++) {
        const x = (i * 173) % CANVAS_W;
        const y = (i * 239) % CANVAS_H;
        ctx.beginPath();
        ctx.arc(x, y, 3 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw track surface
      ctx.fillStyle = COLORS.track;
      ctx.beginPath();
      for (let i = 0; i < this.segments; i++) {
        const p = this.points[i];
        const outerX = p.x + p.nx * this.width;
        const outerY = p.y + p.ny * this.width;
        if (i === 0) ctx.moveTo(outerX, outerY);
        else ctx.lineTo(outerX, outerY);
      }
      ctx.closePath();
      ctx.fill();

      // Inner edge
      ctx.fillStyle = COLORS.trackEdge;
      ctx.beginPath();
      for (let i = 0; i < this.segments; i++) {
        const p = this.points[i];
        const innerX = p.x - p.nx * this.width;
        const innerY = p.y + p.ny * this.width;
        if (i === 0) ctx.moveTo(innerX, innerY);
        else ctx.lineTo(innerX, innerY);
      }
      ctx.closePath();
      ctx.fill();

      // Track edges
      ctx.strokeStyle = COLORS.trackEdge;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < this.segments; i++) {
        const p = this.points[i];
        const outerX = p.x + p.nx * this.width;
        const outerY = p.y + p.ny * this.width;
        if (i === 0) ctx.moveTo(outerX, outerY);
        else ctx.lineTo(outerX, outerY);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.beginPath();
      for (let i = 0; i < this.segments; i++) {
        const p = this.points[i];
        const innerX = p.x - p.nx * this.width;
        const innerY = p.y + p.ny * this.width;
        if (i === 0) ctx.moveTo(innerX, innerY);
        else ctx.lineTo(innerX, innerY);
      }
      ctx.closePath();
      ctx.stroke();

      // Finish line
      const sl = this.startLine;
      const perpX = -sl.ty;
      const perpY = sl.tx;
      ctx.fillStyle = COLORS.finishLine;
      ctx.beginPath();
      ctx.moveTo(sl.x + perpX * this.width, sl.y + perpY * this.width);
      ctx.lineTo(sl.x - perpX * this.width, sl.y - perpY * this.width);
      ctx.lineTo(sl.x - perpX * (this.width + 20), sl.y - perpY * (this.width + 20));
      ctx.lineTo(sl.x + perpX * (this.width + 20), sl.y + perpY * (this.width + 20));
      ctx.closePath();
      ctx.fill();

      // Checkered pattern on finish line
      ctx.fillStyle = '#000000';
      const squares = 12;
      for (let i = 0; i < squares; i++) {
        if (i % 2 === 0) {
          const t = i / squares;
          const x1 = sl.x + perpX * this.width * (1 - t * 2);
          const y1 = sl.y + perpY * this.width * (1 - t * 2);
          const x2 = sl.x + perpX * this.width * (1 - (t + 1/squares) * 2);
          const y2 = sl.y + perpY * this.width * (1 - (t + 1/squares) * 2);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.lineTo(x2 - perpX * 10, y2 - perpY * 10);
          ctx.lineTo(x1 - perpX * 10, y1 - perpY * 10);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Checkpoints (subtle)
      ctx.strokeStyle = COLORS.checkpoint;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      for (const cp of this.checkpoints) {
        if (cp.isFinish) continue;
        const perpX = -sl.ty;
        const perpY = sl.tx;
        ctx.beginPath();
        ctx.moveTo(cp.x + perpX * this.width * 0.8, cp.y + perpY * this.width * 0.8);
        ctx.lineTo(cp.x - perpX * this.width * 0.8, cp.y - perpY * this.width * 0.8);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    },
  };
}