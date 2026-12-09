import assert from 'node:assert/strict';
import { StealthAddressEngine } from '../dist/index.js';

const alice = StealthAddressEngine.generateMetaBundle();
const bob = StealthAddressEngine.generateMetaBundle();

const d1 = StealthAddressEngine.deriveOneTimeDestination(alice.metaAddress);
const d2 = StealthAddressEngine.deriveOneTimeDestination(alice.metaAddress);
const dBob = StealthAddressEngine.deriveOneTimeDestination(bob.metaAddress);

assert.ok(d1.stealthAddress.startsWith('G') && d1.stealthAddress.length === 56);
assert.notStrictEqual(d1.stealthAddress, d2.stealthAddress);

const aliceMatches = StealthAddressEngine.scanDestinations(alice, [d1, dBob, d2]);
assert.strictEqual(aliceMatches.length, 2);
const bobMatches = StealthAddressEngine.scanDestinations(bob, [d1, dBob, d2]);
assert.strictEqual(bobMatches.length, 1);
assert.strictEqual(bobMatches[0].stealthAddress, dBob.stealthAddress);
console.log('✅ DKSAP stealth address derivation & scanner verified!');
