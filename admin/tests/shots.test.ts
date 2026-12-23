import test from 'node:test';
import assert from 'node:assert/strict';
import {validateShots} from '../shared/production';
import {activeSpan, splitShot} from '../src/utils/timing';

const shot = {id: 'a', startSec: 0, endSec: 6, cameraType: 'two_shot', location: 'town_day', headYawOffset: .32, note: 'Keep pose'};
test('T12: independent shot can span lines and split mid-line without losing metadata', () => {
  const shots = splitShot([shot], 0, 3.25, 'b');
  assert.deepEqual(validateShots(shots, 6), []);
  assert.equal(activeSpan(shots, .5), 0);
  assert.equal(activeSpan(shots, 3.1), 0);
  assert.equal(activeSpan(shots, 3.25), 1);
  assert.deepEqual(JSON.parse(JSON.stringify(shots))[1], {...shot, startSec: 3.25, id: 'b'});
  assert.equal(shot.endSec, 6);
});
test('T12: detect overlaps, reversed times and overshoot', () => {
  const invalid = [shot, {...shot, id: 'b', startSec: 4, endSec: 3}];
  assert.equal(validateShots(invalid, 5).length, 3);
  assert.equal(splitShot([shot], 0, 6, 'b').length, 1);
});
