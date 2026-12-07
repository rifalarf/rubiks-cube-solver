import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FACES = 'URFDLB';
export const SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

export type CubieCube = {
  cp: Uint8Array;
  co: Uint8Array;
  ep: Uint8Array;
  eo: Uint8Array;
};

// Corners: 0:URF, 1:UFL, 2:ULB, 3:UBR, 4:DFR, 5:DLF, 6:DBL, 7:DRB
const CORNER_FACELETS: readonly (readonly [number, number, number])[] = [
  [8, 9, 20],   // URF: U9, R1, F3
  [6, 18, 38],  // UFL: U7, F1, L3
  [0, 36, 47],  // ULB: U1, L1, B3
  [2, 45, 11],  // UBR: U3, B1, R3
  [29, 26, 15], // DFR: D3, F9, R7
  [27, 44, 24], // DLF: D1, L9, F7
  [33, 53, 42], // DBL: D7, B9, L7
  [35, 17, 51], // DRB: D9, R9, B7
];

// Edges: 0:UR, 1:UF, 2:UL, 3:UB, 4:DR, 5:DF, 6:DL, 7:DB, 8:FR, 9:FL, 10:BL, 11:BR
const EDGE_FACELETS: readonly (readonly [number, number])[] = [
  [5, 10],  // UR: U6, R2
  [7, 19],  // UF: U8, F2
  [3, 37],  // UL: U4, L2
  [1, 46],  // UB: U2, B2
  [32, 16], // DR: D6, R8
  [28, 25], // DF: D2, F8
  [30, 43], // DL: D4, L8
  [34, 52], // DB: D8, B8
  [23, 12], // FR: F6, R4
  [21, 41], // FL: F4, L6
  [50, 39], // BL: B6, L4
  [48, 14], // BR: B4, R6
];

const CORNER_COLORS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLORS = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// Basic clockwise quarter turns (U, R, F, D, L, B) in pull convention:
// new[to] = old[move[to]]
const BASIC_MOVES: readonly CubieCube[] = [
  // U: UBR->URF->UFL->ULB->UBR; UB->UR->UF->UL->UB
  {
    cp: new Uint8Array([3, 0, 1, 2, 4, 5, 6, 7]),
    co: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]),
    ep: new Uint8Array([3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11]),
    eo: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  // R: DFR->URF(2), URF->UBR(1), UBR->DRB(2), DRB->DFR(1); FR->UR->BR->DR->FR
  {
    cp: new Uint8Array([4, 1, 2, 0, 7, 5, 6, 3]),
    co: new Uint8Array([2, 0, 0, 1, 1, 0, 0, 2]),
    ep: new Uint8Array([8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0]),
    eo: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  // F: UFL->URF(1), DLF->UFL(2), DFR->DLF(1), URF->DFR(2); FL->UF(1), UF->FR(1), FR->DF(1), DF->FL(1)
  {
    cp: new Uint8Array([1, 5, 2, 3, 0, 4, 6, 7]),
    co: new Uint8Array([1, 2, 0, 0, 2, 1, 0, 0]),
    ep: new Uint8Array([0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11]),
    eo: new Uint8Array([0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0]),
  },
  // D: DLF->DFR->DRB->DBL->DLF; DF->DR->DB->DL->DF
  {
    cp: new Uint8Array([0, 1, 2, 3, 5, 6, 7, 4]),
    co: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0]),
    ep: new Uint8Array([0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11]),
    eo: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  // L: ULB->UFL(1), DBL->ULB(2), DLF->DBL(1), UFL->DLF(2); BL->UL->FL->DL->BL
  {
    cp: new Uint8Array([0, 2, 6, 3, 4, 1, 5, 7]),
    co: new Uint8Array([0, 1, 2, 0, 0, 2, 1, 0]),
    ep: new Uint8Array([0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11]),
    eo: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  },
  // B: UBR->ULB(1), DRB->UBR(2), DBL->DRB(1), ULB->DBL(2); BR->UB(1), UB->BL(1), BL->DB(1), DB->BR(1)
  {
    cp: new Uint8Array([0, 1, 3, 7, 4, 5, 2, 6]),
    co: new Uint8Array([0, 0, 1, 2, 0, 0, 2, 1]),
    ep: new Uint8Array([0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7]),
    eo: new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]),
  },
];

export function createSolvedCube(): CubieCube {
  return {
    cp: new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]),
    co: new Uint8Array(8),
    ep: new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    eo: new Uint8Array(12),
  };
}

export function cloneCube(c: CubieCube): CubieCube {
  return {
    cp: c.cp.slice(),
    co: c.co.slice(),
    ep: c.ep.slice(),
    eo: c.eo.slice(),
  };
}

export function multiplyInto(a: CubieCube, b: CubieCube, out: CubieCube): void {
  for (let i = 0; i < 8; i++) {
    const from = b.cp[i];
    out.cp[i] = a.cp[from];
    out.co[i] = (a.co[from] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const from = b.ep[i];
    out.ep[i] = a.ep[from];
    out.eo[i] = (a.eo[from] + b.eo[i]) & 1;
  }
}

export function multiplyCubes(a: CubieCube, b: CubieCube): CubieCube {
  const out = createSolvedCube();
  multiplyInto(a, b, out);
  return out;
}

export const MOVES: CubieCube[] = [];
export const MOVE_EP: Uint8Array[] = [];
export const MOVE_FACE = new Uint8Array(18);

for (let face = 0; face < 6; face++) {
  let cur = BASIC_MOVES[face];
  for (let pow = 0; pow < 3; pow++) {
    const idx = face * 3 + pow;
    const copy = cloneCube(cur);
    MOVES.push(copy);
    MOVE_EP.push(copy.ep);
    MOVE_FACE[idx] = face;
    if (pow < 2) {
      cur = multiplyCubes(cur, BASIC_MOVES[face]);
    }
  }
}

export function applyMove(c: CubieCube, m: number): CubieCube {
  return multiplyCubes(c, MOVES[m]);
}

export function applyMoves(c: CubieCube, moves: readonly number[]): CubieCube {
  let cur = cloneCube(c);
  const tmp = createSolvedCube();
  for (let i = 0; i < moves.length; i++) {
    multiplyInto(cur, MOVES[moves[i]], tmp);
    cur.cp.set(tmp.cp);
    cur.co.set(tmp.co);
    cur.ep.set(tmp.ep);
    cur.eo.set(tmp.eo);
  }
  return cur;
}

export function isSolved(c: CubieCube): boolean {
  for (let i = 0; i < 8; i++) {
    if (c.cp[i] !== i || c.co[i] !== 0) return false;
  }
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  }
  return true;
}

export function invertCube(c: CubieCube): CubieCube {
  const inv = createSolvedCube();
  for (let i = 0; i < 8; i++) {
    const p = c.cp[i];
    inv.cp[p] = i;
    inv.co[p] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const p = c.ep[i];
    inv.ep[p] = i;
    inv.eo[p] = c.eo[i];
  }
  return inv;
}

export function invertMoves(moves: readonly number[]): number[] {
  const out: number[] = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    const face = (m / 3) | 0;
    const pow = m % 3;
    out[i] = face * 3 + (2 - pow);
  }
  return out;
}

export function toFacelets(c: CubieCube): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 6; i++) {
    out[9 * i + 4] = FACES[i];
  }
  for (let i = 0; i < 8; i++) {
    const col = CORNER_COLORS[c.cp[i]];
    const o = c.co[i];
    for (let n = 0; n < 3; n++) {
      out[CORNER_FACELETS[i][(n + o) % 3]] = col[n];
    }
  }
  for (let i = 0; i < 12; i++) {
    const col = EDGE_COLORS[c.ep[i]];
    const o = c.eo[i];
    for (let n = 0; n < 2; n++) {
      out[EDGE_FACELETS[i][(n + o) & 1]] = col[n];
    }
  }
  return out.join('');
}

export function fromFacelets(s: string): CubieCube {
  if (s.length !== 54) throw new Error(`Invalid facelet length: ${s.length}`);
  const c = createSolvedCube();
  for (let i = 0; i < 8; i++) {
    const f = CORNER_FACELETS[i];
    let ori = 0;
    while (ori < 3 && s[f[ori]] !== 'U' && s[f[ori]] !== 'D') ori++;
    if (ori === 3) throw new Error(`Invalid corner orientation at ${i}`);
    const c0 = s[f[ori]];
    const c1 = s[f[(ori + 1) % 3]];
    const c2 = s[f[(ori + 2) % 3]];
    let idx = -1;
    for (let j = 0; j < 8; j++) {
      const cc = CORNER_COLORS[j];
      if (cc[0] === c0 && cc[1] === c1 && cc[2] === c2) {
        idx = j;
        break;
      }
    }
    if (idx < 0) throw new Error(`Invalid corner piece at ${i}`);
    c.cp[i] = idx;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const f = EDGE_FACELETS[i];
    const a = s[f[0]];
    const b = s[f[1]];
    let idx = -1;
    let ori = 0;
    for (let j = 0; j < 12; j++) {
      const ec = EDGE_COLORS[j];
      if (ec[0] === a && ec[1] === b) {
        idx = j;
        ori = 0;
        break;
      }
      if (ec[0] === b && ec[1] === a) {
        idx = j;
        ori = 1;
        break;
      }
    }
    if (idx < 0) throw new Error(`Invalid edge piece at ${i}`);
    c.ep[i] = idx;
    c.eo[i] = ori;
  }
  return c;
}

// 3D Axis Rotation Conjugation (S_URF3): T(x, y, z) = (y, z, x)
// Maps U->R->F->U and D->L->B->D.
const FACE_FRAMES: readonly (readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
])[] = [
  [[0, 1, 0], [1, 0, 0], [0, 0, 1]],   // U
  [[1, 0, 0], [0, 0, -1], [0, -1, 0]], // R
  [[0, 0, 1], [1, 0, 0], [0, -1, 0]],  // F
  [[0, -1, 0], [1, 0, 0], [0, 0, -1]], // D
  [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], // L
  [[0, 0, -1], [-1, 0, 0], [0, -1, 0]],// B
];

const URF3_RELABEL: Record<string, string> = {
  U: 'R',
  R: 'F',
  F: 'U',
  D: 'L',
  L: 'B',
  B: 'D',
};

// URF3_PULL[newIdx] = oldIdx whose sticker moves to newIdx
const URF3_PULL = new Uint8Array(54);
{
  const posKey = (x: number, y: number, z: number, nx: number, ny: number, nz: number): string =>
    `${x},${y},${z}|${nx},${ny},${nz}`;
  const posToIdx = new Map<string, number>();
  const idxInfo: [number, number, number, number, number, number][] = new Array(54);
  for (let f = 0; f < 6; f++) {
    const [n, r, d] = FACE_FRAMES[f];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const idx = f * 9 + row * 3 + col;
        const dc = col - 1;
        const dr = row - 1;
        const x = n[0] + dc * r[0] + dr * d[0];
        const y = n[1] + dc * r[1] + dr * d[1];
        const z = n[2] + dc * r[2] + dr * d[2];
        posToIdx.set(posKey(x, y, z, n[0], n[1], n[2]), idx);
        idxInfo[idx] = [x, y, z, n[0], n[1], n[2]];
      }
    }
  }
  for (let oldIdx = 0; oldIdx < 54; oldIdx++) {
    const [x, y, z, nx, ny, nz] = idxInfo[oldIdx];
    const newIdx = posToIdx.get(posKey(y, z, x, ny, nz, nx));
    if (newIdx === undefined) throw new Error('URF3 geometry mismatch');
    URF3_PULL[newIdx] = oldIdx;
  }
}

export function rotateFaceletsURF3(s: string): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 54; i++) {
    out[i] = URF3_RELABEL[s[URF3_PULL[i]]];
  }
  return out.join('');
}

// Inverse face mapping when unrotating from URF3-conjugated cube back to original:
// Forward rotation maps U->R->F->U and D->L->B->D, so unmapping is R->U, F->R, U->F, L->D, B->L, D->B.
export const FACE_UNMAP = new Uint8Array([2, 0, 1, 5, 3, 4]);

export function unmapMoves(moves: readonly number[], axisCount: number): number[] {
  const out = moves.slice();
  for (let a = 0; a < axisCount; a++) {
    for (let i = 0; i < out.length; i++) {
      const m = out[i];
      const face = (m / 3) | 0;
      const pow = m % 3;
      out[i] = FACE_UNMAP[face] * 3 + pow;
    }
  }
  return out;
}

export function simplifyMoves(moves: readonly number[]): number[] {
  let cur = moves.slice();
  let changed = true;
  while (changed) {
    changed = false;
    const next: number[] = [];
    let i = 0;
    while (i < cur.length) {
      const f0 = (cur[i] / 3) | 0;
      const axis = f0 % 3; // 0:{U,D}, 1:{R,L}, 2:{F,B}
      let pA = 0;
      let pB = 0;
      let count = 0;
      while (i < cur.length && ((cur[i] / 3) | 0) % 3 === axis) {
        const f = (cur[i] / 3) | 0;
        const p = (cur[i] % 3) + 1;
        if (f === axis) pA = (pA + p) & 3;
        else pB = (pB + p) & 3;
        count++;
        i++;
      }
      const emittedCount = (pA !== 0 ? 1 : 0) + (pB !== 0 ? 1 : 0);
      if (emittedCount < count) changed = true;
      if (pA !== 0) next.push(axis * 3 + (pA - 1));
      if (pB !== 0) next.push((axis + 3) * 3 + (pB - 1));
    }
    cur = next;
  }
  return cur;
}

export function formatMoves(moves: readonly number[]): string {
  const parts: string[] = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const f = (m / 3) | 0;
    const p = m % 3;
    parts[i] = FACES[f] + (p === 0 ? '' : p === 1 ? '2' : "'");
  }
  return parts.join(' ');
}

// ============================================================================
// Coordinates, Move Tables, and Pairwise Pruning Tables
// ============================================================================

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_CP = 40320;
export const N_UDEP = 40320;
export const N_SP = 24;

export const G1_MOVES = new Uint8Array([0, 1, 2, 4, 7, 9, 10, 11, 13, 16]);
export const NON_G1_MOVES = new Uint8Array([3, 5, 6, 8, 12, 14, 15, 17]);
export const G1_MOVE_FACE = new Uint8Array(10);
for (let i = 0; i < 10; i++) {
  G1_MOVE_FACE[i] = MOVE_FACE[G1_MOVES[i]];
}

const COMB: number[][] = Array.from({ length: 13 }, () => new Array(5).fill(0));
for (let n = 0; n <= 12; n++) {
  COMB[n][0] = 1;
  for (let k = 1; k <= 4; k++) {
    COMB[n][k] = n < k ? 0 : COMB[n - 1][k - 1] + COMB[n - 1][k];
  }
}

export function getTwist(co: Uint8Array): number {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + co[i];
  return t;
}

export function setTwist(co: Uint8Array, twist: number): void {
  let t = twist;
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    const v = t % 3;
    co[i] = v;
    sum += v;
    t = (t / 3) | 0;
  }
  co[7] = (3 - (sum % 3)) % 3;
}

export function getFlip(eo: Uint8Array): number {
  let f = 0;
  for (let i = 0; i < 11; i++) f = (f << 1) | eo[i];
  return f;
}

export function setFlip(eo: Uint8Array, flip: number): void {
  let f = flip;
  let par = 0;
  for (let i = 10; i >= 0; i--) {
    const v = f & 1;
    eo[i] = v;
    par ^= v;
    f >>>= 1;
  }
  eo[11] = par;
}

export function getSlice(ep: Uint8Array): number {
  let s = 0;
  let k = 0;
  for (let i = 0; i < 12; i++) {
    if (ep[i] >= 8) {
      k++;
      s += COMB[i][k];
    }
  }
  return 494 - s;
}

export function setSlice(ep: Uint8Array, slice: number): void {
  let s = 494 - slice;
  let k = 4;
  let ud = 0;
  let sl = 8;
  for (let i = 11; i >= 0; i--) {
    if (k > 0 && s >= COMB[i][k]) {
      s -= COMB[i][k];
      k--;
      ep[i] = sl++;
    } else {
      ep[i] = ud++;
    }
  }
}

export function rankPerm(arr: Uint8Array, offset: number, n: number): number {
  let r = 0;
  for (let i = 0; i < n; i++) {
    let inv = 0;
    const ai = arr[offset + i];
    for (let j = i + 1; j < n; j++) {
      if (arr[offset + j] < ai) inv++;
    }
    r = r * (n - i) + inv;
  }
  return r;
}

export function unrankPerm(idx: number, n: number, out: Uint8Array, offset: number, baseVal = 0): void {
  const digits = new Uint8Array(n);
  let r = idx;
  for (let i = n - 1; i >= 0; i--) {
    const radix = n - i;
    digits[i] = r % radix;
    r = (r / radix) | 0;
  }
  const pool = new Uint8Array(n);
  for (let i = 0; i < n; i++) pool[i] = i;
  let poolLen = n;
  for (let i = 0; i < n; i++) {
    const d = digits[i];
    out[offset + i] = pool[d] + baseVal;
    for (let j = d; j < poolLen - 1; j++) {
      pool[j] = pool[j + 1];
    }
    poolLen--;
  }
}

export type SolverTables = {
  twistMove: Uint16Array;
  flipMove: Uint16Array;
  sliceMove: Uint16Array;
  cpMove: Uint16Array;
  cpG1Move: Uint16Array;
  udepG1Move: Uint16Array;
  spG1Move: Uint8Array;
  pruneTwistSlice: Uint8Array;
  pruneFlipSlice: Uint8Array;
  pruneTwistFlip: Uint8Array;
  pruneCpSp: Uint8Array;
  pruneUdepSp: Uint8Array;
  pruneCp: Uint8Array;
};

function buildPairPruning(
  nA: number,
  nB: number,
  moveA: Uint16Array,
  moveB: Uint16Array | Uint8Array,
  stride: number,
): Uint8Array {
  const total = nA * nB;
  const table = new Uint8Array(total);
  table.fill(255);
  table[0] = 0;
  let done = 1;
  let depth = 0;

  while (done < total) {
    const prevDone = done;
    if (done * 20 < total * 9) {
      for (let a = 0; a < nA; a++) {
        const baseIdx = a * nB;
        const baseA = a * stride;
        for (let b = 0; b < nB; b++) {
          if (table[baseIdx + b] === depth) {
            const baseB = b * stride;
            for (let m = 0; m < stride; m++) {
              const nbIdx = moveA[baseA + m] * nB + moveB[baseB + m];
              if (table[nbIdx] === 255) {
                table[nbIdx] = depth + 1;
                done++;
              }
            }
          }
        }
      }
    } else {
      for (let a = 0; a < nA; a++) {
        const baseIdx = a * nB;
        const baseA = a * stride;
        for (let b = 0; b < nB; b++) {
          if (table[baseIdx + b] === 255) {
            const baseB = b * stride;
            for (let m = 0; m < stride; m++) {
              const nbIdx = moveA[baseA + m] * nB + moveB[baseB + m];
              if (table[nbIdx] === depth) {
                table[baseIdx + b] = depth + 1;
                done++;
                break;
              }
            }
          }
        }
      }
    }
    if (done === prevDone) break;
    depth++;
  }
  return table;
}

let cachedTables: SolverTables | null = null;

export function getTables(): SolverTables {
  if (cachedTables !== null) return cachedTables;

  const twistMove = new Uint16Array(N_TWIST * 18);
  const co = new Uint8Array(8);
  const coOut = new Uint8Array(8);
  for (let t = 0; t < N_TWIST; t++) {
    setTwist(co, t);
    const base = t * 18;
    for (let m = 0; m < 18; m++) {
      const mv = MOVES[m];
      for (let i = 0; i < 8; i++) coOut[i] = (co[mv.cp[i]] + mv.co[i]) % 3;
      twistMove[base + m] = getTwist(coOut);
    }
  }

  const flipMove = new Uint16Array(N_FLIP * 18);
  const eo = new Uint8Array(12);
  const eoOut = new Uint8Array(12);
  for (let f = 0; f < N_FLIP; f++) {
    setFlip(eo, f);
    const base = f * 18;
    for (let m = 0; m < 18; m++) {
      const mv = MOVES[m];
      for (let i = 0; i < 12; i++) eoOut[i] = (eo[mv.ep[i]] + mv.eo[i]) & 1;
      flipMove[base + m] = getFlip(eoOut);
    }
  }

  const sliceMove = new Uint16Array(N_SLICE * 18);
  const ep = new Uint8Array(12);
  const epOut = new Uint8Array(12);
  for (let s = 0; s < N_SLICE; s++) {
    setSlice(ep, s);
    const base = s * 18;
    for (let m = 0; m < 18; m++) {
      const mep = MOVE_EP[m];
      for (let i = 0; i < 12; i++) epOut[i] = ep[mep[i]];
      sliceMove[base + m] = getSlice(epOut);
    }
  }

  const cpMove = new Uint16Array(N_CP * 18);
  const cpG1Move = new Uint16Array(N_CP * 10);
  const cp = new Uint8Array(8);
  const cpOut = new Uint8Array(8);
  for (let c = 0; c < N_CP; c++) {
    unrankPerm(c, 8, cp, 0);
    const base18 = c * 18;
    for (let m = 0; m < 18; m++) {
      const mcp = MOVES[m].cp;
      for (let i = 0; i < 8; i++) cpOut[i] = cp[mcp[i]];
      cpMove[base18 + m] = rankPerm(cpOut, 0, 8);
    }
    const base10 = c * 10;
    for (let gi = 0; gi < 10; gi++) {
      cpG1Move[base10 + gi] = cpMove[base18 + G1_MOVES[gi]];
    }
  }

  const udepG1Move = new Uint16Array(N_UDEP * 10);
  for (let u = 0; u < N_UDEP; u++) {
    unrankPerm(u, 8, ep, 0);
    const base10 = u * 10;
    for (let gi = 0; gi < 10; gi++) {
      const mep = MOVE_EP[G1_MOVES[gi]];
      for (let i = 0; i < 8; i++) epOut[i] = ep[mep[i]];
      udepG1Move[base10 + gi] = rankPerm(epOut, 0, 8);
    }
  }

  const spG1Move = new Uint8Array(N_SP * 10);
  for (let sp = 0; sp < N_SP; sp++) {
    unrankPerm(sp, 4, ep, 8, 8);
    const base10 = sp * 10;
    for (let gi = 0; gi < 10; gi++) {
      const mep = MOVE_EP[G1_MOVES[gi]];
      for (let i = 8; i < 12; i++) epOut[i] = ep[mep[i]];
      spG1Move[base10 + gi] = rankPerm(epOut, 8, 4);
    }
  }

  const pruneTwistSlice = buildPairPruning(N_TWIST, N_SLICE, twistMove, sliceMove, 18);
  const pruneFlipSlice = buildPairPruning(N_FLIP, N_SLICE, flipMove, sliceMove, 18);
  const pruneTwistFlip = buildPairPruning(N_TWIST, N_FLIP, twistMove, flipMove, 18);
  const pruneCpSp = buildPairPruning(N_CP, N_SP, cpG1Move, spG1Move, 10);
  const pruneUdepSp = buildPairPruning(N_UDEP, N_SP, udepG1Move, spG1Move, 10);

  const pruneCp = new Uint8Array(N_CP);
  for (let c = 0; c < N_CP; c++) {
    const base = c * N_SP;
    let minD = 255;
    for (let sp = 0; sp < N_SP; sp++) {
      const d = pruneCpSp[base + sp];
      if (d < minD) minD = d;
    }
    pruneCp[c] = minD;
  }

  cachedTables = {
    twistMove,
    flipMove,
    sliceMove,
    cpMove,
    cpG1Move,
    udepG1Move,
    spG1Move,
    pruneTwistSlice,
    pruneFlipSlice,
    pruneTwistFlip,
    pruneCpSp,
    pruneUdepSp,
    pruneCp,
  };
  return cachedTables;
}

// ============================================================================
// Two-Phase IDA* Solver (6 Orientations + Deterministic Node Budget)
// ============================================================================

type SearchRoot = {
  axis: number;
  inv: boolean;
  origIndex: number;
  cube: CubieCube;
  ep: Uint8Array;
  twist: number;
  flip: number;
  slice: number;
  cp: number;
  h1: number;
  inG1: boolean;
};

export type SolveResult = {
  moves: number[];
  nodes: number;
};

const STOP_LEN = 14;
export const DEFAULT_TOTAL_BUDGET = 25_000_000;

export function solveCube(origFacelets: string, cubeBudget: number): SolveResult {
  const origCube = fromFacelets(origFacelets);
  if (isSolved(origCube)) {
    return { moves: [], nodes: 0 };
  }

  const tbl = getTables();
  const {
    twistMove,
    flipMove,
    sliceMove,
    cpMove,
    cpG1Move,
    udepG1Move,
    spG1Move,
    pruneTwistSlice,
    pruneFlipSlice,
    pruneTwistFlip,
    pruneCpSp,
    pruneUdepSp,
    pruneCp,
  } = tbl;

  // Build 6 orientations: 3 axis rotations x (normal, inverse)
  const roots: SearchRoot[] = [];
  let sRot = origFacelets;
  for (let axis = 0; axis < 3; axis++) {
    const cNormal = fromFacelets(sRot);
    const cInv = invertCube(cNormal);
    const pair: [boolean, CubieCube][] = [
      [false, cNormal],
      [true, cInv],
    ];
    for (let p = 0; p < 2; p++) {
      const [inv, cube] = pair[p];
      const twist = getTwist(cube.co);
      const flip = getFlip(cube.eo);
      const slice = getSlice(cube.ep);
      const cp = rankPerm(cube.cp, 0, 8);
      const hTS = pruneTwistSlice[twist * N_SLICE + slice];
      const hFS = pruneFlipSlice[flip * N_SLICE + slice];
      const hTF = pruneTwistFlip[twist * N_FLIP + flip];
      const h1 = Math.max(hTS, hFS, hTF);
      roots.push({
        axis,
        inv,
        origIndex: roots.length,
        cube,
        ep: cube.ep,
        twist,
        flip,
        slice,
        cp,
        h1,
        inG1: twist === 0 && flip === 0 && slice === 0,
      });
    }
    if (axis < 2) {
      sRot = rotateFaceletsURF3(sRot);
    }
  }

  roots.sort((a, b) => (a.h1 !== b.h1 ? a.h1 - b.h1 : a.origIndex - b.origIndex));

  const p1Path = new Uint8Array(32);
  const p2Path = new Uint8Array(32);
  const epBuf0 = new Uint8Array(12);
  const epBuf1 = new Uint8Array(12);

  let nodes = 0;
  let stopBudget = 0;
  let aborted = false;
  let bestSol: number[] | null = null;
  let bestLen = 99;
  let maxTotalLen = 22;
  let curMaxD2Cap = 11;
  let stopOnFirst = false;

  function searchP2(
    cp: number,
    udep: number,
    sp: number,
    rem: number,
    prevFace: number,
    depth: number,
  ): boolean {
    if (rem === 0) {
      return cp === 0 && udep === 0 && sp === 0;
    }
    nodes++;
    if (stopBudget > 0 && nodes >= stopBudget) {
      aborted = true;
      return false;
    }

    const cpBase = cp * 10;
    const udBase = udep * 10;
    const spBase = sp * 10;
    const nextRem = rem - 1;

    for (let gi = 0; gi < 10; gi++) {
      const face = G1_MOVE_FACE[gi];
      if (prevFace >= 0) {
        if (depth === 0) {
          if (face === prevFace) continue;
        } else {
          if (face === prevFace || prevFace - face === 3) continue;
        }
      }

      const ncp = cpG1Move[cpBase + gi];
      const nsp = spG1Move[spBase + gi];
      if (pruneCpSp[ncp * N_SP + nsp] > nextRem) continue;

      const nudep = udepG1Move[udBase + gi];
      if (pruneUdepSp[nudep * N_SP + nsp] > nextRem) continue;

      p2Path[depth] = G1_MOVES[gi];
      if (searchP2(ncp, nudep, nsp, nextRem, face, depth + 1)) {
        return true;
      }
      if (aborted) return false;
    }
    return false;
  }

  function recordLeafSolution(d1Total: number, d2: number, root: SearchRoot): void {
    let raw: number[] = new Array(d1Total + d2);
    for (let i = 0; i < d1Total; i++) raw[i] = p1Path[i];
    for (let i = 0; i < d2; i++) raw[d1Total + i] = p2Path[i];
    if (root.inv) raw = invertMoves(raw);
    if (root.axis > 0) raw = unmapMoves(raw, root.axis);
    const simp = simplifyMoves(raw);
    if (!isSolved(applyMoves(origCube, simp))) {
      throw new Error('Internal verification failed: candidate did not solve cube');
    }
    if (simp.length < bestLen) {
      bestSol = simp;
      bestLen = simp.length;
      maxTotalLen = bestLen - 1;
    }
  }

  function searchP1(
    twist: number,
    flip: number,
    slice: number,
    cp: number,
    rem: number,
    prevFace: number,
    depth: number,
    d1Total: number,
    root: SearchRoot,
  ): void {
    if (aborted || bestLen <= STOP_LEN || d1Total > maxTotalLen) return;
    if (stopOnFirst && bestSol !== null) return;

    if (rem === 0) {
      if (twist !== 0 || flip !== 0 || slice !== 0) return;
      const maxD2 = Math.min(maxTotalLen - d1Total, curMaxD2Cap);
      if (maxD2 < 0) return;

      if (pruneCp[cp] > maxD2) return;

      epBuf0.set(root.ep);
      for (let i = 0; i < d1Total; i++) {
        const mep = MOVE_EP[p1Path[i]];
        if ((i & 1) === 0) {
          for (let k = 0; k < 12; k++) epBuf1[k] = epBuf0[mep[k]];
        } else {
          for (let k = 0; k < 12; k++) epBuf0[k] = epBuf1[mep[k]];
        }
      }
      const finalEp = (d1Total & 1) === 0 ? epBuf0 : epBuf1;

      const sp = rankPerm(finalEp, 8, 4);
      const hCpSp = pruneCpSp[cp * N_SP + sp];
      if (hCpSp > maxD2) return;

      const udep = rankPerm(finalEp, 0, 8);
      const hUdSp = pruneUdepSp[udep * N_SP + sp];
      if (hUdSp > maxD2) return;

      const h2 = hCpSp > hUdSp ? hCpSp : hUdSp;
      const p2PrevFace = d1Total > 0 ? MOVE_FACE[p1Path[d1Total - 1]] : -1;

      for (let d2 = h2; d2 <= maxD2; d2++) {
        if (searchP2(cp, udep, sp, d2, p2PrevFace, 0)) {
          recordLeafSolution(d1Total, d2, root);
          break;
        }
        if (aborted) break;
      }
      return;
    }

    if (depth > 0 && twist === 0 && flip === 0 && slice === 0) return;

    nodes++;
    if (stopBudget > 0 && nodes >= stopBudget) {
      aborted = true;
      return;
    }

    const useNonG1Only = rem === 1 || (depth === 0 && root.inG1);
    const moveCount = useNonG1Only ? 8 : 18;
    const twBase = twist * 18;
    const flBase = flip * 18;
    const slBase = slice * 18;
    const cpBase = cp * 18;
    const nextRem = rem - 1;

    for (let i = 0; i < moveCount; i++) {
      const m = useNonG1Only ? NON_G1_MOVES[i] : i;
      const face = MOVE_FACE[m];
      if (prevFace >= 0 && (face === prevFace || prevFace - face === 3)) continue;

      const ntw = twistMove[twBase + m];
      const nsl = sliceMove[slBase + m];
      if (pruneTwistSlice[ntw * N_SLICE + nsl] > nextRem) continue;

      const nfl = flipMove[flBase + m];
      if (pruneFlipSlice[nfl * N_SLICE + nsl] > nextRem) continue;
      if (pruneTwistFlip[ntw * N_FLIP + nfl] > nextRem) continue;

      const ncp = cpMove[cpBase + m];
      p1Path[depth] = m;
      searchP1(ntw, nfl, nsl, ncp, nextRem, face, depth + 1, d1Total, root);

      if (aborted || bestLen <= STOP_LEN || d1Total > maxTotalLen) return;
      if (stopOnFirst && bestSol !== null) return;
    }
  }

  // Phase A: budgeted multi-orientation iterative deepening
  for (let d1 = 0; d1 <= 12 && d1 <= maxTotalLen && bestLen > STOP_LEN; d1++) {
    if (bestSol !== null && nodes >= cubeBudget) break;
    let anyAborted = false;
    for (let oi = 0; oi < 6; oi++) {
      const r = roots[oi];
      if (r.h1 > d1 || bestLen <= STOP_LEN || d1 > maxTotalLen) continue;
      if (bestSol === null) {
        curMaxD2Cap = 11;
        stopBudget = d1 >= 10 ? cubeBudget : 0;
      } else {
        curMaxD2Cap = 14;
        const remBudget = cubeBudget - nodes;
        if (remBudget <= 0) {
          anyAborted = true;
          break;
        }
        const slice = Math.max(1, Math.floor(remBudget / (6 - oi)));
        stopBudget = nodes + slice;
      }
      aborted = false;
      searchP1(r.twist, r.flip, r.slice, r.cp, d1, -1, 0, d1, r);
      if (aborted) anyAborted = true;
    }
    if (bestSol !== null && (nodes >= cubeBudget || anyAborted)) break;
  }

  // Phase B: guaranteed fallback if Phase A found no solution
  if (bestSol === null) {
    maxTotalLen = 30;
    curMaxD2Cap = 20;
    stopBudget = 0;
    aborted = false;
    stopOnFirst = true;
    for (let d1 = roots[0].h1; d1 <= 12 && bestSol === null; d1++) {
      searchP1(
        roots[0].twist,
        roots[0].flip,
        roots[0].slice,
        roots[0].cp,
        d1,
        -1,
        0,
        d1,
        roots[0],
      );
    }
  }

  if (bestSol === null || !isSolved(applyMoves(origCube, bestSol))) {
    throw new Error('Failed to solve cube');
  }
  return { moves: bestSol, nodes };
}

function runCli(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const ids = readdirSync(inputDir)
    .sort()
    .filter((id) => existsSync(join(inputDir, id, 'cube.txt')));

  getTables();
  let remainingBudget = DEFAULT_TOTAL_BUDGET;
  const n = ids.length;
  for (let i = 0; i < n; i++) {
    const id = ids[i];
    const cubeBudget = Math.floor(remainingBudget / (n - i));
    const facelets = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8').trim();
    const res = solveCube(facelets, cubeBudget);
    remainingBudget = Math.max(0, remainingBudget - res.nodes);
    mkdirSync(join(outputDir, id), { recursive: true });
    writeFileSync(join(outputDir, id, 'solution.txt'), `${formatMoves(res.moves)}\n`);
  }
}

function isDirectRun(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (isDirectRun()) {
  runCli();
}
