export interface VectorStroke {
  color: string;
  size: number;
  points: [number, number][];
}

export interface WordEntry {
  id: string;
  idWord: string;
  enWord: string;
  category: { id: string; en: string };
  strokes: VectorStroke[];
}

const clamp01 = (v: number): number => Math.round(Math.max(0.02, Math.min(0.98, v)) * 1000) / 1000;
const pt = (x: number, y: number): [number, number] => [clamp01(x), clamp01(y)];

function circlePts(cx: number, cy: number, rx: number, ry = rx, steps = 18): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    out.push(pt(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  return out;
}

function arcPts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startRad: number,
  endRad: number,
  steps = 12,
): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = startRad + (i / steps) * (endRad - startRad);
    out.push(pt(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry));
  }
  return out;
}

function rectPts(x: number, y: number, w: number, h: number): [number, number][] {
  return [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h), pt(x, y)];
}

function polyPts(pts: [number, number][], close = true): [number, number][] {
  const res = pts.map(([x, y]) => pt(x, y));
  if (close && res.length > 1) res.push(res[0]);
  return res;
}

function linePts(x1: number, y1: number, x2: number, y2: number): [number, number][] {
  return [pt(x1, y1), pt(x2, y2)];
}

const s = (color: string, size: number, points: [number, number][]): VectorStroke => ({
  color,
  size,
  points,
});

const CAT_ANIMAL = { id: 'Hewan', en: 'Animal' };
const CAT_FOOD = { id: 'Makanan', en: 'Food' };
const CAT_OBJECT = { id: 'Benda', en: 'Object' };
const CAT_VEHICLE = { id: 'Kendaraan', en: 'Vehicle' };
const CAT_NATURE = { id: 'Alam', en: 'Nature' };

export const WORD_BANK: readonly WordEntry[] = [
  {
    id: 'cat',
    idWord: 'Kucing',
    enWord: 'Cat',
    category: CAT_ANIMAL,
    strokes: [
      s('#1E293B', 6, circlePts(0.5, 0.56, 0.16, 0.2)),
      s('#1E293B', 6, polyPts([[0.36, 0.42], [0.34, 0.24], [0.46, 0.37]], false)),
      s('#1E293B', 6, polyPts([[0.64, 0.42], [0.66, 0.24], [0.54, 0.37]], false)),
      s('#0F172A', 5, circlePts(0.44, 0.52, 0.015, 0.02, 8)),
      s('#0F172A', 5, circlePts(0.56, 0.52, 0.015, 0.02, 8)),
      s('#FF4D6D', 5, polyPts([[0.48, 0.57], [0.52, 0.57], [0.5, 0.61]])),
      s('#475569', 4, linePts(0.38, 0.58, 0.24, 0.54)),
      s('#475569', 4, linePts(0.62, 0.58, 0.76, 0.54)),
      s('#475569', 4, linePts(0.38, 0.62, 0.25, 0.66)),
      s('#475569', 4, linePts(0.62, 0.62, 0.75, 0.66)),
    ],
  },
  {
    id: 'rocket',
    idWord: 'Roket',
    enWord: 'Rocket',
    category: CAT_VEHICLE,
    strokes: [
      s('#334155', 6, polyPts([[0.5, 0.14], [0.6, 0.38], [0.6, 0.72], [0.4, 0.72], [0.4, 0.38]])),
      s('#00B8F4', 6, circlePts(0.5, 0.45, 0.055, 0.085)),
      s('#FF4D6D', 6, polyPts([[0.4, 0.58], [0.28, 0.78], [0.4, 0.72]])),
      s('#FF4D6D', 6, polyPts([[0.6, 0.58], [0.72, 0.78], [0.6, 0.72]])),
      s('#FF9F1C', 7, polyPts([[0.44, 0.74], [0.5, 0.92], [0.56, 0.74]], false)),
    ],
  },
  {
    id: 'house',
    idWord: 'Rumah',
    enWord: 'House',
    category: CAT_OBJECT,
    strokes: [
      s('#1E293B', 6, rectPts(0.3, 0.46, 0.4, 0.36)),
      s('#FF4D6D', 7, polyPts([[0.24, 0.48], [0.5, 0.18], [0.76, 0.48]])),
      s('#B45309', 6, rectPts(0.45, 0.62, 0.1, 0.2)),
      s('#00B8F4', 5, rectPts(0.34, 0.54, 0.08, 0.1)),
      s('#00B8F4', 5, rectPts(0.58, 0.54, 0.08, 0.1)),
    ],
  },
  {
    id: 'pizza',
    idWord: 'Pizza',
    enWord: 'Pizza',
    category: CAT_FOOD,
    strokes: [
      s('#F59E0B', 7, polyPts([[0.5, 0.18], [0.76, 0.78], [0.24, 0.78]])),
      s('#B45309', 10, arcPts(0.5, 0.66, 0.28, 0.16, 0.15 * Math.PI, 0.85 * Math.PI)),
      s('#EF4444', 6, circlePts(0.5, 0.44, 0.03, 0.045, 10)),
      s('#EF4444', 6, circlePts(0.42, 0.62, 0.03, 0.045, 10)),
      s('#EF4444', 6, circlePts(0.59, 0.64, 0.03, 0.045, 10)),
    ],
  },
  {
    id: 'sun',
    idWord: 'Matahari',
    enWord: 'Sun',
    category: CAT_NATURE,
    strokes: [
      s('#F59E0B', 7, circlePts(0.5, 0.5, 0.14, 0.22)),
      s('#FF9F1C', 6, linePts(0.5, 0.1, 0.5, 0.22)),
      s('#FF9F1C', 6, linePts(0.5, 0.78, 0.5, 0.9)),
      s('#FF9F1C', 6, linePts(0.24, 0.5, 0.32, 0.5)),
      s('#FF9F1C', 6, linePts(0.68, 0.5, 0.76, 0.5)),
      s('#FF9F1C', 6, linePts(0.32, 0.24, 0.39, 0.33)),
      s('#FF9F1C', 6, linePts(0.68, 0.24, 0.61, 0.33)),
      s('#FF9F1C', 6, linePts(0.32, 0.76, 0.39, 0.67)),
      s('#FF9F1C', 6, linePts(0.68, 0.76, 0.61, 0.67)),
    ],
  },
  {
    id: 'crown',
    idWord: 'Mahkota',
    enWord: 'Crown',
    category: CAT_OBJECT,
    strokes: [
      s('#F59E0B', 8, polyPts([[0.22, 0.72], [0.2, 0.3], [0.38, 0.5], [0.5, 0.22], [0.62, 0.5], [0.8, 0.3], [0.78, 0.72]])),
      s('#FF4D6D', 6, circlePts(0.5, 0.6, 0.028, 0.045, 10)),
      s('#00B8F4', 6, circlePts(0.33, 0.62, 0.024, 0.036, 10)),
      s('#10B981', 6, circlePts(0.67, 0.62, 0.024, 0.036, 10)),
    ],
  },
  {
    id: 'boat',
    idWord: 'Kapal',
    enWord: 'Boat',
    category: CAT_VEHICLE,
    strokes: [
      s('#78350F', 7, polyPts([[0.22, 0.62], [0.78, 0.62], [0.68, 0.8], [0.32, 0.8]])),
      s('#334155', 6, linePts(0.5, 0.62, 0.5, 0.2)),
      s('#00B8F4', 6, polyPts([[0.5, 0.22], [0.72, 0.56], [0.5, 0.56]])),
      s('#0284C7', 5, arcPts(0.32, 0.84, 0.1, 0.05, Math.PI, Math.PI * 2)),
      s('#0284C7', 5, arcPts(0.52, 0.84, 0.1, 0.05, Math.PI, Math.PI * 2)),
      s('#0284C7', 5, arcPts(0.7, 0.84, 0.08, 0.05, Math.PI, Math.PI * 2)),
    ],
  },
  {
    id: 'tree',
    idWord: 'Pohon',
    enWord: 'Tree',
    category: CAT_NATURE,
    strokes: [
      s('#78350F', 8, rectPts(0.45, 0.56, 0.1, 0.3)),
      s('#10B981', 8, circlePts(0.5, 0.38, 0.17, 0.2)),
      s('#059669', 6, circlePts(0.38, 0.44, 0.1, 0.12)),
      s('#059669', 6, circlePts(0.62, 0.44, 0.1, 0.12)),
    ],
  },
  {
    id: 'coffee',
    idWord: 'Kopi',
    enWord: 'Coffee',
    category: CAT_FOOD,
    strokes: [
      s('#451A03', 6, rectPts(0.32, 0.4, 0.32, 0.4)),
      s('#451A03', 6, arcPts(0.64, 0.58, 0.08, 0.12, -Math.PI / 2, Math.PI / 2)),
      s('#78350F', 5, linePts(0.26, 0.82, 0.72, 0.82)),
      s('#94A3B8', 4, polyPts([[0.42, 0.34], [0.4, 0.24], [0.44, 0.16]], false)),
      s('#94A3B8', 4, polyPts([[0.54, 0.34], [0.56, 0.24], [0.52, 0.16]], false)),
    ],
  },
  {
    id: 'car',
    idWord: 'Mobil',
    enWord: 'Car',
    category: CAT_VEHICLE,
    strokes: [
      s('#EF4444', 7, rectPts(0.18, 0.52, 0.64, 0.22)),
      s('#EF4444', 7, polyPts([[0.28, 0.52], [0.38, 0.34], [0.64, 0.34], [0.74, 0.52]])),
      s('#1E293B', 7, circlePts(0.32, 0.74, 0.06, 0.095)),
      s('#1E293B', 7, circlePts(0.68, 0.74, 0.06, 0.095)),
      s('#00B8F4', 5, rectPts(0.38, 0.38, 0.12, 0.12)),
    ],
  },
  {
    id: 'fish',
    idWord: 'Ikan',
    enWord: 'Fish',
    category: CAT_ANIMAL,
    strokes: [
      s('#00B8F4', 7, circlePts(0.46, 0.5, 0.2, 0.16)),
      s('#00B8F4', 7, polyPts([[0.66, 0.5], [0.82, 0.32], [0.82, 0.68]])),
      s('#0F172A', 5, circlePts(0.35, 0.46, 0.018, 0.028, 8)),
      s('#0284C7', 5, arcPts(0.44, 0.5, 0.07, 0.1, -0.7, 0.7)),
    ],
  },
  {
    id: 'star',
    idWord: 'Bintang',
    enWord: 'Star',
    category: CAT_NATURE,
    strokes: [
      s('#F59E0B', 7, polyPts([[0.5, 0.12], [0.58, 0.38], [0.82, 0.38], [0.63, 0.56], [0.7, 0.84], [0.5, 0.66], [0.3, 0.84], [0.37, 0.56], [0.18, 0.38], [0.42, 0.38]])),
    ],
  },
  {
    id: 'umbrella',
    idWord: 'Payung',
    enWord: 'Umbrella',
    category: CAT_OBJECT,
    strokes: [
      s('#FF4D6D', 7, arcPts(0.5, 0.52, 0.28, 0.34, Math.PI, Math.PI * 2)),
      s('#FF4D6D', 6, linePts(0.22, 0.52, 0.78, 0.52)),
      s('#334155', 6, linePts(0.5, 0.52, 0.5, 0.82)),
      s('#334155', 6, arcPts(0.44, 0.82, 0.06, 0.08, 0, Math.PI)),
    ],
  },
  {
    id: 'glasses',
    idWord: 'Kacamata',
    enWord: 'Glasses',
    category: CAT_OBJECT,
    strokes: [
      s('#1E293B', 7, circlePts(0.32, 0.52, 0.13, 0.18)),
      s('#1E293B', 7, circlePts(0.68, 0.52, 0.13, 0.18)),
      s('#1E293B', 6, linePts(0.45, 0.52, 0.55, 0.52)),
      s('#00B8F4', 4, linePts(0.26, 0.44, 0.34, 0.38)),
      s('#00B8F4', 4, linePts(0.62, 0.44, 0.7, 0.38)),
    ],
  },
  {
    id: 'clock',
    idWord: 'Jam',
    enWord: 'Clock',
    category: CAT_OBJECT,
    strokes: [
      s('#1E293B', 7, circlePts(0.5, 0.5, 0.24, 0.36)),
      s('#EF4444', 6, linePts(0.5, 0.5, 0.5, 0.28)),
      s('#0F172A', 6, linePts(0.5, 0.5, 0.64, 0.58)),
      s('#F59E0B', 5, circlePts(0.5, 0.5, 0.02, 0.03, 8)),
    ],
  },
  {
    id: 'cake',
    idWord: 'Kue',
    enWord: 'Cake',
    category: CAT_FOOD,
    strokes: [
      s('#F59E0B', 7, rectPts(0.28, 0.48, 0.44, 0.32)),
      s('#FB7185', 6, rectPts(0.28, 0.48, 0.44, 0.12)),
      s('#334155', 5, linePts(0.5, 0.48, 0.5, 0.28)),
      s('#FF9F1C', 7, circlePts(0.5, 0.22, 0.03, 0.055, 10)),
      s('#94A3B8', 5, linePts(0.2, 0.82, 0.8, 0.82)),
    ],
  },
  {
    id: 'cloud',
    idWord: 'Awan',
    enWord: 'Cloud',
    category: CAT_NATURE,
    strokes: [
      s('#38BDF8', 7, arcPts(0.36, 0.56, 0.14, 0.18, Math.PI * 0.5, Math.PI * 1.5)),
      s('#38BDF8', 7, arcPts(0.5, 0.42, 0.16, 0.2, Math.PI, Math.PI * 2)),
      s('#38BDF8', 7, arcPts(0.64, 0.56, 0.14, 0.18, -Math.PI * 0.5, Math.PI * 0.5)),
      s('#38BDF8', 7, linePts(0.36, 0.74, 0.64, 0.74)),
    ],
  },
  {
    id: 'mountain',
    idWord: 'Gunung',
    enWord: 'Mountain',
    category: CAT_NATURE,
    strokes: [
      s('#334155', 7, polyPts([[0.16, 0.8], [0.46, 0.2], [0.72, 0.8]])),
      s('#475569', 7, polyPts([[0.48, 0.8], [0.68, 0.36], [0.88, 0.8]])),
      s('#FFFFFF', 6, polyPts([[0.38, 0.36], [0.46, 0.2], [0.54, 0.36]], false)),
    ],
  },
  {
    id: 'apple',
    idWord: 'Apel',
    enWord: 'Apple',
    category: CAT_FOOD,
    strokes: [
      s('#EF4444', 8, circlePts(0.5, 0.56, 0.18, 0.24)),
      s('#78350F', 6, linePts(0.5, 0.32, 0.52, 0.18)),
      s('#10B981', 6, polyPts([[0.52, 0.24], [0.64, 0.18], [0.6, 0.32]])),
    ],
  },
  {
    id: 'ball',
    idWord: 'Bola',
    enWord: 'Ball',
    category: CAT_OBJECT,
    strokes: [
      s('#1E293B', 7, circlePts(0.5, 0.5, 0.22, 0.34)),
      s('#FF4D6D', 5, arcPts(0.5, 0.5, 0.12, 0.34, -Math.PI / 2, Math.PI / 2)),
      s('#00B8F4', 5, linePts(0.28, 0.5, 0.72, 0.5)),
    ],
  },
  {
    id: 'hat',
    idWord: 'Topi',
    enWord: 'Hat',
    category: CAT_OBJECT,
    strokes: [
      s('#1E293B', 7, rectPts(0.32, 0.26, 0.36, 0.38)),
      s('#1E293B', 8, linePts(0.18, 0.64, 0.82, 0.64)),
      s('#FF4D6D', 7, linePts(0.32, 0.54, 0.68, 0.54)),
    ],
  },
  {
    id: 'key',
    idWord: 'Kunci',
    enWord: 'Key',
    category: CAT_OBJECT,
    strokes: [
      s('#F59E0B', 7, circlePts(0.32, 0.5, 0.1, 0.16)),
      s('#F59E0B', 7, linePts(0.42, 0.5, 0.8, 0.5)),
      s('#F59E0B', 7, linePts(0.68, 0.5, 0.68, 0.66)),
      s('#F59E0B', 7, linePts(0.76, 0.5, 0.76, 0.62)),
    ],
  },
  {
    id: 'book',
    idWord: 'Buku',
    enWord: 'Book',
    category: CAT_OBJECT,
    strokes: [
      s('#0284C7', 7, rectPts(0.26, 0.2, 0.48, 0.62)),
      s('#1E293B', 6, linePts(0.34, 0.2, 0.34, 0.82)),
      s('#F8FAFC', 5, linePts(0.42, 0.38, 0.66, 0.38)),
      s('#F8FAFC', 5, linePts(0.42, 0.5, 0.62, 0.5)),
    ],
  },
  {
    id: 'lamp',
    idWord: 'Lampu',
    enWord: 'Lamp',
    category: CAT_OBJECT,
    strokes: [
      s('#F59E0B', 7, polyPts([[0.32, 0.48], [0.42, 0.22], [0.58, 0.22], [0.68, 0.48]])),
      s('#334155', 7, linePts(0.5, 0.48, 0.5, 0.78)),
      s('#334155', 8, linePts(0.36, 0.8, 0.64, 0.8)),
    ],
  },
  {
    id: 'flower',
    idWord: 'Bunga',
    enWord: 'Flower',
    category: CAT_NATURE,
    strokes: [
      s('#10B981', 7, linePts(0.5, 0.48, 0.5, 0.86)),
      s('#FF4D6D', 6, circlePts(0.5, 0.26, 0.06, 0.09, 10)),
      s('#FF4D6D', 6, circlePts(0.4, 0.38, 0.06, 0.09, 10)),
      s('#FF4D6D', 6, circlePts(0.6, 0.38, 0.06, 0.09, 10)),
      s('#F59E0B', 7, circlePts(0.5, 0.38, 0.05, 0.08, 10)),
    ],
  },
  {
    id: 'plane',
    idWord: 'Pesawat',
    enWord: 'Plane',
    category: CAT_VEHICLE,
    strokes: [
      s('#334155', 7, linePts(0.18, 0.5, 0.82, 0.5)),
      s('#00B8F4', 7, polyPts([[0.38, 0.5], [0.52, 0.22], [0.58, 0.5], [0.52, 0.78]])),
      s('#FF4D6D', 6, polyPts([[0.18, 0.5], [0.22, 0.34], [0.3, 0.5]])),
    ],
  },
  {
    id: 'icecream',
    idWord: 'Es Krim',
    enWord: 'Ice Cream',
    category: CAT_FOOD,
    strokes: [
      s('#D97706', 7, polyPts([[0.4, 0.5], [0.6, 0.5], [0.5, 0.86]])),
      s('#FB7185', 8, circlePts(0.5, 0.4, 0.11, 0.14)),
      s('#38BDF8', 7, circlePts(0.5, 0.26, 0.08, 0.1)),
    ],
  },
  {
    id: 'robot',
    idWord: 'Robot',
    enWord: 'Robot',
    category: CAT_OBJECT,
    strokes: [
      s('#475569', 7, rectPts(0.32, 0.28, 0.36, 0.32)),
      s('#00B8F4', 6, rectPts(0.38, 0.38, 0.08, 0.08)),
      s('#00B8F4', 6, rectPts(0.54, 0.38, 0.08, 0.08)),
      s('#475569', 6, linePts(0.5, 0.28, 0.5, 0.14)),
      s('#10B981', 6, rectPts(0.36, 0.62, 0.28, 0.24)),
    ],
  },
  {
    id: 'butterfly',
    idWord: 'Kupu-kupu',
    enWord: 'Butterfly',
    category: CAT_ANIMAL,
    strokes: [
      s('#1E293B', 7, linePts(0.5, 0.32, 0.5, 0.72)),
      s('#FF9F1C', 7, circlePts(0.36, 0.42, 0.12, 0.16)),
      s('#FF9F1C', 7, circlePts(0.64, 0.42, 0.12, 0.16)),
      s('#FF4D6D', 6, circlePts(0.39, 0.64, 0.08, 0.11)),
      s('#FF4D6D', 6, circlePts(0.61, 0.64, 0.08, 0.11)),
    ],
  },
  {
    id: 'heart',
    idWord: 'Hati',
    enWord: 'Heart',
    category: CAT_OBJECT,
    strokes: [
      s('#FF4D6D', 8, polyPts([[0.5, 0.82], [0.24, 0.48], [0.3, 0.28], [0.44, 0.28], [0.5, 0.4], [0.56, 0.28], [0.7, 0.28], [0.76, 0.48]])),
    ],
  },
  {
    id: 'camera',
    idWord: 'Kamera',
    enWord: 'Camera',
    category: CAT_OBJECT,
    strokes: [
      s('#1E293B', 7, rectPts(0.24, 0.34, 0.52, 0.4)),
      s('#1E293B', 6, rectPts(0.38, 0.24, 0.18, 0.1)),
      s('#00B8F4', 7, circlePts(0.5, 0.54, 0.1, 0.15)),
      s('#FF9F1C', 5, circlePts(0.68, 0.42, 0.024, 0.036, 8)),
    ],
  },
  {
    id: 'trophy',
    idWord: 'Piala',
    enWord: 'Trophy',
    category: CAT_OBJECT,
    strokes: [
      s('#F59E0B', 7, polyPts([[0.34, 0.22], [0.66, 0.22], [0.6, 0.54], [0.4, 0.54]])),
      s('#F59E0B', 7, linePts(0.5, 0.54, 0.5, 0.76)),
      s('#B45309', 8, rectPts(0.36, 0.76, 0.28, 0.1)),
      s('#F59E0B', 5, arcPts(0.34, 0.36, 0.08, 0.12, Math.PI / 2, Math.PI * 1.5)),
      s('#F59E0B', 5, arcPts(0.66, 0.36, 0.08, 0.12, -Math.PI / 2, Math.PI / 2)),
    ],
  },
  {
    id: 'donut',
    idWord: 'Donat',
    enWord: 'Donut',
    category: CAT_FOOD,
    strokes: [
      s('#D97706', 8, circlePts(0.5, 0.5, 0.22, 0.32)),
      s('#D97706', 6, circlePts(0.5, 0.5, 0.08, 0.12)),
      s('#FB7185', 5, arcPts(0.5, 0.5, 0.16, 0.24, Math.PI, Math.PI * 2)),
    ],
  },
  {
    id: 'bicycle',
    idWord: 'Sepeda',
    enWord: 'Bicycle',
    category: CAT_VEHICLE,
    strokes: [
      s('#1E293B', 7, circlePts(0.3, 0.66, 0.12, 0.18)),
      s('#1E293B', 7, circlePts(0.7, 0.66, 0.12, 0.18)),
      s('#00B8F4', 6, polyPts([[0.3, 0.66], [0.46, 0.4], [0.66, 0.4], [0.7, 0.66], [0.48, 0.66]], false)),
      s('#FF4D6D', 6, linePts(0.62, 0.34, 0.72, 0.34)),
    ],
  },
  {
    id: 'castle',
    idWord: 'Kastil',
    enWord: 'Castle',
    category: CAT_OBJECT,
    strokes: [
      s('#475569', 7, rectPts(0.24, 0.44, 0.52, 0.38)),
      s('#475569', 6, rectPts(0.2, 0.26, 0.14, 0.56)),
      s('#475569', 6, rectPts(0.66, 0.26, 0.14, 0.56)),
      s('#FF4D6D', 6, polyPts([[0.18, 0.26], [0.27, 0.12], [0.36, 0.26]])),
      s('#FF4D6D', 6, polyPts([[0.64, 0.26], [0.73, 0.12], [0.82, 0.26]])),
      s('#1E293B', 6, rectPts(0.45, 0.62, 0.1, 0.2)),
    ],
  },
  {
    id: 'anchor',
    idWord: 'Jangkar',
    enWord: 'Anchor',
    category: CAT_OBJECT,
    strokes: [
      s('#334155', 7, circlePts(0.5, 0.22, 0.05, 0.075)),
      s('#334155', 7, linePts(0.5, 0.3, 0.5, 0.78)),
      s('#334155', 7, linePts(0.36, 0.4, 0.64, 0.4)),
      s('#334155', 7, arcPts(0.5, 0.58, 0.2, 0.24, 0.15 * Math.PI, 0.85 * Math.PI)),
    ],
  },
];

export function findWordById(wordId: string): WordEntry | undefined {
  return WORD_BANK.find((w) => w.id === wordId);
}

export function getWordText(entry: WordEntry, locale: 'id' | 'en'): string {
  return locale === 'en' ? entry.enWord : entry.idWord;
}

export function findWordByText(text: string, locale: 'id' | 'en'): WordEntry | undefined {
  const norm = normalizeGuess(text);
  return WORD_BANK.find((w) => normalizeGuess(getWordText(w, locale)) === norm);
}

export function normalizeGuess(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}
