import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry, Group, Mesh} from 'three';
import {recoverPivots} from '../../src/animation/avatarRig';

test('13-part exact avatar turns mask, bangs and long hair with the head, leaving paws and tail alone', () => {
  const root = new Group();
  function add(name: string, x: number, y: number, height = 1) {
    const mesh = new Mesh(new BoxGeometry(1, height, 1));
    mesh.name = name;
    mesh.position.set(x, y, 0);
    root.add(mesh);
    return mesh;
  }
  const parts = [2.1, 2.6, 2.1, 2.6, 1.95, 2.64, 3.8, 1.4, .7, .1, 1.4, .7, .1]
    .map((y, i) => add('Player' + (i + 1), [-.85, -.6, .85, .6][i] ?? 0, y));
  const hair = add('Handle1', 0, 3.16, 2.8);
  const paws = add('Handle2', 0, 1.74);
  const mask = add('Handle3', 0, 3.92);
  const tail = add('Handle4', 0, 1.85);
  const bangs = add('Handle5', 0, 4.2);
  recoverPivots(root);
  const head = root.getObjectByName('Head')!;
  for (const obj of [parts[6], mask, hair, bangs]) assert.ok(obj.parent === head);
  for (const obj of [parts[0], paws, tail]) assert.ok(obj.parent === root);
  assert.equal(head.position.y, 3.3);
});
