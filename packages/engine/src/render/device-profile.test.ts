import { describe, expect, it } from 'vitest';

import { deviceProfile, profileFor } from './device-profile.js';

const computer = profileFor({ isTouch: false, shortSide: 1117, memoryGb: 8 });

describe('what a device is spared', () => {
  it('leaves a computer as it was, whatever the size of its window or its memory', () => {
    expect(computer).toMatchObject({
      isPhone: false,
      pixelRatio: 2,
      samples: 4,
      shadowMapPx: 2048,
      nearM: [1150, 1450],
      farM: [4300, 5200],
      downloads: 5,
      farCopyM: null,
      forgets: false,
      paintPx: 2048,
      mapM: 5,
      soundHz: 32_000,
      leastFrameMs: 0,
    });
    expect(profileFor({ isTouch: false, shortSide: 390, memoryGb: 2 })).toBe(computer);
  });

  it('takes a large screen that can be touched for a computer', () => {
    expect(profileFor({ isTouch: true, shortSide: 1440, memoryGb: undefined })).toBe(computer);
  });

  it('spares phones and tablets', () => {
    for (const shortSide of [320, 393, 768, 1032]) {
      const phone = profileFor({ isTouch: true, shortSide, memoryGb: undefined });
      expect(phone.isPhone).toBe(true);
      expect(phone.pixelRatio).toBeLessThan(computer.pixelRatio);
      expect(phone.nearM[0]).toBeLessThan(phone.nearM[1]);
      expect(phone.farM[0]).toBeLessThan(phone.farM[1]);
    }
  });

  it('keeps the square in front of somebody until its simple copy is far enough away', () => {
    const { farCopyM, nearM } = profileFor({ isTouch: true, shortSide: 393, memoryGb: 8 });
    expect(nearM[0]).toBeGreaterThan(farCopyM ?? Infinity);
  });

  it('asks for the true houses from nearer on a phone than on a tablet', () => {
    const phone = profileFor({ isTouch: true, shortSide: 393, memoryGb: 8 });
    const tablet = profileFor({ isTouch: true, shortSide: 820, memoryGb: 8 });
    expect(phone.nearM[1]).toBeLessThan(tablet.nearM[0]);
    expect(tablet.nearM[0]).toBeGreaterThan(tablet.farCopyM ?? Infinity);
  });

  it('spares a phone that says it has little memory a little more', () => {
    const large = profileFor({ isTouch: true, shortSide: 393, memoryGb: 8 });
    const small = profileFor({ isTouch: true, shortSide: 393, memoryGb: 2 });
    expect(small.pixelRatio).toBeLessThan(large.pixelRatio);
  });

  it('is a computer where there is no page at all', () => {
    expect(deviceProfile()).toBe(computer);
  });
});
