import type { CampusData, CampusZone } from '../world/types';
import type { RemotePlayerSnapshot } from '../multiplayer/types';
import type { StuartHuntSystem } from './stuartHunt';

export class MinimapRenderer {
  private baseCanvas: HTMLCanvasElement;
  private readonly minX = -650;
  private readonly maxX = 650;
  private readonly minZ = -850;
  private readonly maxZ = 750;

  constructor(campus: CampusData) {
    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = 640;
    this.baseCanvas.height = 780;
    this.renderBaseMap(campus);
  }

  private worldToPx(x: number, z: number, w: number, h: number): [number, number] {
    const u = (x - this.minX) / (this.maxX - this.minX);
    const v = (z - this.minZ) / (this.maxZ - this.minZ);
    return [u * w, v * h];
  }

  pxToWorld(u: number, v: number): [number, number] {
    return [
      this.minX + u * (this.maxX - this.minX),
      this.minZ + v * (this.maxZ - this.minZ),
    ];
  }

  private renderBaseMap(campus: CampusData): void {
    const c = this.baseCanvas;
    const ctx = c.getContext('2d')!;
    const w = c.width;
    const h = c.height;

    ctx.fillStyle = '#0c1829';
    ctx.fillRect(0, 0, w, h);

    // Subtle ocean gradient on far west edge
    const oceanGrad = ctx.createLinearGradient(0, 0, w * 0.14, 0);
    oceanGrad.addColorStop(0, 'rgba(20, 92, 138, 0.55)');
    oceanGrad.addColorStop(1, 'rgba(12, 24, 41, 0)');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, w * 0.14, h);

    // Lawns & green space
    ctx.fillStyle = 'rgba(72, 122, 82, 0.35)';
    for (const a of campus.areas) {
      if (a.kind !== 'lawn' && a.kind !== 'forest') continue;
      ctx.beginPath();
      a.poly.forEach(([x, z], idx) => {
        const [px, py] = this.worldToPx(x, z, w, h);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
    }

    // Roads & pedestrian Spine
    for (const r of campus.roads) {
      if (r.pts.length < 2) continue;
      ctx.beginPath();
      r.pts.forEach(([x, z], idx) => {
        const [px, py] = this.worldToPx(x, z, w, h);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (r.kind === 'pedestrian') {
        ctx.strokeStyle = 'rgba(220, 200, 165, 0.55)';
        ctx.lineWidth = 3.2;
      } else if (r.kind === 'trolley') {
        ctx.strokeStyle = 'rgba(215, 65, 75, 0.65)';
        ctx.lineWidth = 2.4;
      } else if (r.kind === 'road') {
        ctx.strokeStyle = 'rgba(148, 168, 195, 0.32)';
        ctx.lineWidth = 2.0;
      } else {
        ctx.strokeStyle = 'rgba(148, 168, 195, 0.14)';
        ctx.lineWidth = 1.0;
      }
      ctx.stroke();
    }

    // Buildings
    ctx.fillStyle = 'rgba(184, 198, 218, 0.52)';
    for (const b of campus.buildings) {
      if (b.poly.length < 3) continue;
      ctx.beginPath();
      b.poly.forEach(([x, z], idx) => {
        const [px, py] = this.worldToPx(x, z, w, h);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
    }

    // Highlight Geisel Library octagon at center
    const [gx, gy] = this.worldToPx(0, 0, w, h);
    ctx.fillStyle = '#ffcd00';
    ctx.beginPath();
    ctx.arc(gx, gy, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawCorner(
    canvas: HTMLCanvasElement,
    px: number,
    pz: number,
    yaw: number,
    stuart: StuartHuntSystem,
    remotePlayers: RemotePlayerSnapshot[] = [],
  ): void {
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Draw zoomed window centered on player
    const viewSpan = 420; // meters visible across corner minimap
    const baseW = this.baseCanvas.width;
    const baseH = this.baseCanvas.height;
    const [cx, cy] = this.worldToPx(px, pz, baseW, baseH);
    const sw = (viewSpan / (this.maxX - this.minX)) * baseW;
    const sh = (viewSpan / (this.maxZ - this.minZ)) * baseH;

    ctx.fillStyle = '#0c1829';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(this.baseCanvas, cx - sw * 0.5, cy - sh * 0.5, sw, sh, 0, 0, w, h);

    // Draw Stuart Collection pins relative to player
    for (const piece of stuart.pieces) {
      const dx = (piece.x - px) / viewSpan;
      const dz = (piece.z - pz) / viewSpan;
      const sx = w * 0.5 + dx * w;
      const sy = h * 0.5 + dz * h;
      if (sx < 6 || sx > w - 6 || sy < 6 || sy > h - 6) continue;

      ctx.beginPath();
      ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = stuart.found.has(piece.id) ? '#34d399' : '#ffcd00';
      ctx.fill();
    }

    // Draw online friends on corner minimap
    for (const rp of remotePlayers) {
      const dx = (rp.x - px) / viewSpan;
      const dz = (rp.z - pz) / viewSpan;
      const sx = w * 0.5 + dx * w;
      const sy = h * 0.5 + dz * h;
      if (sx < 6 || sx > w - 6 || sy < 6 || sy > h - 6) continue;

      ctx.beginPath();
      ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#00c6d7';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Player heading chevron at center
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(-yaw);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.2, 5.5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5.2, 5.5);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#00629b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  drawFullMap(
    canvas: HTMLCanvasElement,
    px: number,
    pz: number,
    yaw: number,
    zones: CampusZone[],
    stuart: StuartHuntSystem,
    remotePlayers: RemotePlayerSnapshot[] = [],
  ): void {
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.baseCanvas, 0, 0, w, h);

    // Stuart Collection pins
    for (const p of stuart.pieces) {
      const [sx, sy] = this.worldToPx(p.x, p.z, w, h);
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fillStyle = stuart.found.has(p.id) ? '#34d399' : '#ffcd00';
      ctx.fill();
      ctx.strokeStyle = '#0c1829';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Zone labels
    ctx.font = '500 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    for (const z of zones) {
      const [zx, zy] = this.worldToPx(z.x, z.z, w, h);
      ctx.fillStyle = 'rgba(11, 20, 35, 0.78)';
      const tw = ctx.measureText(z.name).width + 12;
      ctx.fillRect(zx - tw * 0.5, zy - 10, tw, 18);
      ctx.fillStyle = '#eef4fa';
      ctx.fillText(z.name, zx, zy + 3);
    }

    // Remote friends
    ctx.font = '600 11px Inter, sans-serif';
    for (const rp of remotePlayers) {
      const [rx, ry] = this.worldToPx(rp.x, rp.z, w, h);
      ctx.beginPath();
      ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#00c6d7';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      const label = rp.name.slice(0, 14);
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(0, 98, 155, 0.88)';
      ctx.fillRect(rx - tw * 0.5, ry - 23, tw, 15);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, rx, ry - 12);
    }

    // Player chevron
    const [ux, uy] = this.worldToPx(px, pz, w, h);
    ctx.save();
    ctx.translate(ux, uy);
    ctx.rotate(-yaw);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#00629b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}
