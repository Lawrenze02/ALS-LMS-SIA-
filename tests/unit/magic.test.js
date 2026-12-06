'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { matchesExtension } = require('../../utils/magicBytes');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

test('real files match their extension', () => {
  assert.ok(matchesExtension('.png', PNG));
  assert.ok(matchesExtension('.PDF', Buffer.from('%PDF-1.7 ...')));
  assert.ok(matchesExtension('.docx', Buffer.from([0x50, 0x4b, 3, 4])));
  assert.ok(matchesExtension('.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0])));
  assert.ok(matchesExtension('.txt', Buffer.from('plain words')));
});

test('renamed or binary files are rejected', () => {
  assert.equal(matchesExtension('.png', Buffer.from('MZ\x90\x00 an exe')), false);
  assert.equal(matchesExtension('.pdf', Buffer.from('<html><script>')), false);
  assert.equal(matchesExtension('.txt', Buffer.from([0x4d, 0x5a, 0x00, 0x01])), false);
  assert.equal(matchesExtension('.exe', Buffer.from('MZ')), false);
  assert.equal(matchesExtension('.png', Buffer.alloc(0)), false);
});
