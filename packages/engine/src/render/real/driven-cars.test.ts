import { Group, Scene } from 'three';
import { describe, expect, it } from 'vitest';

import { createDrivenCars } from './driven-cars.js';

describe('createDrivenCars', () => {
  const scene = new Scene();
  const car = new Group();
  car.name = 'car-3';
  scene.add(car, new Group());
  const cars = createDrivenCars();
  const lit = (nowMs: number): number[] => {
    const found: number[] = [];
    cars.each(nowMs, (_, strength) => found.push(strength));
    return found;
  };

  it('lights a car when it moves and not before', () => {
    cars.find(scene);
    expect(lit(0)).toEqual([]);
    car.position.x = 1;
    expect(lit(100)).toEqual([1]);
  });

  it('leaves it lit at a red light, and lets it go out when it is parked', () => {
    expect(lit(30_000)).toEqual([1]);
    expect(lit(44_800)[0]).toBeCloseTo(0.5);
    expect(lit(46_000)).toEqual([]);
  });

  it('forgets a car that is hidden or gone', () => {
    car.position.x = 2;
    car.visible = false;
    expect(lit(50_000)).toEqual([]);
    car.visible = true;
    expect(lit(50_100)).toEqual([1]);
    scene.remove(car);
    cars.find(scene);
    expect(lit(50_200)).toEqual([]);
  });
});
