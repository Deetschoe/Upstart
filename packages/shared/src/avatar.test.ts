import { describe, expect, it } from 'vitest';
import {
  AVATAR_IDS,
  AVATAR_TINT_SLOTS,
  DEFAULT_AVATAR_APPEARANCE,
  isAvatarAppearance,
  isAvatarId,
  isTint,
} from './avatar.js';

describe('isAvatarId', () => {
  it('accepts every id in the manifest', () => {
    for (const id of AVATAR_IDS) {
      expect(isAvatarId(id)).toBe(true);
    }
  });

  it('rejects an unknown id, so it can never become a fetch path', () => {
    expect(isAvatarId('../../etc/passwd')).toBe(false);
    expect(isAvatarId('vrm-01')).toBe(false);
    expect(isAvatarId('')).toBe(false);
    expect(isAvatarId(0)).toBe(false);
  });
});

describe('isTint', () => {
  it('accepts the one canonical spelling', () => {
    expect(isTint('#a1b2c3')).toBe(true);
    expect(isTint('#000000')).toBe(true);
  });

  it('rejects everything that is not lowercase #rrggbb', () => {
    expect(isTint('#A1B2C3')).toBe(false);
    expect(isTint('a1b2c3')).toBe(false);
    expect(isTint('#abc')).toBe(false);
    expect(isTint('#a1b2c3d4')).toBe(false);
    expect(isTint('red')).toBe(false);
    expect(isTint('<script>')).toBe(false);
  });
});

describe('isAvatarAppearance', () => {
  it('accepts the default appearance', () => {
    expect(isAvatarAppearance(DEFAULT_AVATAR_APPEARANCE)).toBe(true);
  });

  it('accepts a partial tint set', () => {
    expect(isAvatarAppearance({ avatarId: 'female', tints: ['#ff0044', null] })).toBe(true);
    expect(isAvatarAppearance({ avatarId: 'male', tints: [] })).toBe(true);
  });

  it('rejects an unknown base id', () => {
    expect(isAvatarAppearance({ avatarId: 'goblin', tints: [] })).toBe(false);
  });

  it('rejects more tints than there are slots, which bounds what a client can send', () => {
    const tints = Array.from({ length: AVATAR_TINT_SLOTS + 1 }, () => null);
    expect(isAvatarAppearance({ avatarId: 'male', tints })).toBe(false);
  });

  it('rejects a tint that is not a colour', () => {
    expect(isAvatarAppearance({ avatarId: 'male', tints: ['url(x)'] })).toBe(false);
    expect(isAvatarAppearance({ avatarId: 'male', tints: [undefined] })).toBe(false);
  });

  it('rejects non-records and missing fields', () => {
    expect(isAvatarAppearance(null)).toBe(false);
    expect(isAvatarAppearance('male')).toBe(false);
    expect(isAvatarAppearance({ avatarId: 'male' })).toBe(false);
  });
});
