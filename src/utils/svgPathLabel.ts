// Titik tempat menaruh label di atas sebuah bentuk SVG (mis. nama prefektur di peta).

export interface PathLabelPoint {
  x: number;
  y: number;
  /** Lebar dan tinggi kotak pembatas bagian terbesar, untuk menakar ukuran tulisan. */
  width: number;
  height: number;
}

/**
 * Titik berat bagian terbesar sebuah path. Pulau-pulau kecil diabaikan supaya
 * label jatuh di daratan utama. Hanya membaca perintah `m`/`M`, `l`/`L`, dan `z`
 * (garis lurus), yaitu yang dipakai data peta; perintah lain membuat hasilnya null.
 */
export function pathLabelPoint(path: string): PathLabelPoint | null {
  const tokens = path.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g);
  if (!tokens) return null;
  const rings: Array<Array<[number, number]>> = [];
  let ring: Array<[number, number]> = [];
  let command = "";
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  let firstOfCommand = false;
  for (let index = 0; index < tokens.length; ) {
    const token = tokens[index];
    if (/^[a-zA-Z]$/.test(token)) {
      if (!/^[mMlLzZ]$/.test(token)) return null;
      command = token;
      firstOfCommand = true;
      index += 1;
      if (command === "z" || command === "Z") {
        if (ring.length) rings.push(ring);
        ring = [];
        x = startX;
        y = startY;
      }
      continue;
    }
    const a = Number(token);
    const b = Number(tokens[index + 1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    index += 2;
    const relative = command === "m" || command === "l";
    x = relative ? x + a : a;
    y = relative ? y + b : b;
    if ((command === "m" || command === "M") && firstOfCommand) {
      if (ring.length) rings.push(ring);
      ring = [];
      startX = x;
      startY = y;
    }
    firstOfCommand = false;
    ring.push([x, y]);
  }
  if (ring.length) rings.push(ring);

  let best: PathLabelPoint | null = null;
  let bestArea = 0;
  for (const points of rings) {
    if (points.length < 3) continue;
    let twiceArea = 0;
    let cx = 0;
    let cy = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    points.forEach(([px, py], i) => {
      const [nx, ny] = points[(i + 1) % points.length];
      const cross = px * ny - nx * py;
      twiceArea += cross;
      cx += (px + nx) * cross;
      cy += (py + ny) * cross;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    });
    const area = Math.abs(twiceArea) / 2;
    if (area <= bestArea || twiceArea === 0) continue;
    bestArea = area;
    best = { x: cx / (3 * twiceArea), y: cy / (3 * twiceArea), width: maxX - minX, height: maxY - minY };
  }
  return best;
}

export interface MapLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  /** Makin besar makin didahulukan saat tempatnya berebut. */
  priority: number;
}

/**
 * Pilih label yang muat tanpa saling menimpa pada ukuran huruf tertentu.
 * Label berprioritas tinggi ditaruh dulu; yang menabraknya disembunyikan.
 * Lebar tulisan ditaksir dari jumlah huruf (huruf tebal sans-serif ≈ 0,62 × tinggi).
 */
export function fitMapLabels(labels: MapLabel[], fontSize: number, charWidth = 0.62): string[] {
  const placed: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  const shown: string[] = [];
  const halfHeight = (fontSize * 1.15) / 2;
  for (const label of [...labels].sort((a, b) => b.priority - a.priority)) {
    const halfWidth = (label.text.length * charWidth * fontSize) / 2;
    const box = { left: label.x - halfWidth, right: label.x + halfWidth, top: label.y - halfHeight, bottom: label.y + halfHeight };
    if (placed.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) continue;
    placed.push(box);
    shown.push(label.id);
  }
  return shown;
}
