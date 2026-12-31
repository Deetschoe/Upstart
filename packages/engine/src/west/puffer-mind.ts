/** How the little train goes: once round the lake, a while at its station, and round again. */

const TOP_MPS = 4.2;
const GATHER = 0.55;
const BRAKE = 0.9;
const HARD = 3;
const WAITS_S = 16;
/** Somebody has paid and is sitting: no reason to wait for the rest of the family. */
const SEATED_S = 2.2;

export interface Puffer {
  /** Of the nose along the line, from nought to its length. */
  s: number;
  mps: number;
  /** Still to stand at the station. Nought while it runs. */
  waitS: number;
}

export function createPuffer(longM: number, stationS: number) {
  const train: Puffer = { s: stationS, mps: 0, waitS: WAITS_S };
  /** Metres it has yet to go before it is back. */
  let leftM = 0;
  return {
    train,
    hurry(): void {
      train.waitS = Math.min(train.waitS, SEATED_S);
    },
    /** `freeM` is how much line before it is clear. Says when it sets off, and when it is back. */
    step(deltaS: number, freeM: number): 'off' | 'back' | null {
      if (train.waitS > 0) {
        train.waitS = Math.max(0, train.waitS - deltaS);
        if (train.waitS > 0) return null;
        leftM = longM;
        return 'off';
      }
      const room = Math.min(leftM, Math.max(0, freeM - 2));
      const wanted = Math.min(TOP_MPS, Math.sqrt(2 * BRAKE * room));
      const most = (wanted > train.mps ? GATHER : HARD) * deltaS;
      train.mps += Math.max(-most, Math.min(most, wanted - train.mps));
      const on = Math.min(train.mps * deltaS, room);
      leftM -= on;
      train.s = (train.s + on) % longM;
      if (leftM > 0.05) return null;
      Object.assign(train, { s: stationS, mps: 0, waitS: WAITS_S });
      return 'back';
    },
  };
}
