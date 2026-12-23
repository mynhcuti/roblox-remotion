import assert from 'node:assert/strict';
import test from 'node:test';
import {stabilizeGarment} from '../../src/animation/garment';

for (const r15 of [true, false]) {
  test(`R${r15 ? 15 : 6} keeps coat clear of sleeves and cuffs clear of legs`, () => {
    const pos = [
      -2,2.1,0, -1,3.9,0, -2,4,0,
      2,2.1,0, 1,3.9,0, 2,4,0,
      -1.6,1,0, 1.6,1,0, 0,4.48,0,
      -1.6,1,0, -1,0,0, 1.6,1,0,
      -1.9,1.94,0, -1.1,2.2,0, -1.5,2,0,
    ];
    const j = new Uint16Array(pos.length / 3 * 4).fill(3);
    const w = new Float32Array(j.length).fill(1);
    assert.equal(stabilizeGarment(pos, undefined, j, w, r15), 4);
    for (let i = 0; i < pos.length / 3; i++) {
      let sum = 0;
      for (let k = i * 4; k < i * 4 + 4; k++) {
        sum += w[k];
        if (!w[k]) continue;
        const arm = r15 ? j[k] >= 2 && j[k] <= 5 : j[k] === 1 || j[k] === 2;
        assert.equal(arm, i < 6 || i >= 12);
      }
      assert.ok(Math.abs(sum - 1) < 1e-6);
    }
  });
}
