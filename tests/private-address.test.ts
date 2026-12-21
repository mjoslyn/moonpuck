// Compose's link reader refuses addresses on the server's own machine and network, IPv4 inside IPv6 too.
import { describe, expect, it } from 'vitest';
import { privateAddress } from '../src/lib/compose/private-address';

describe('privateAddress', () => {
  it('refuses IPv4-compatible, NAT64, Teredo and the reserved IPv4 blocks', () => {
    for (const ip of ['::', '::1', '::7f00:1', '::a9fe:a9fe', '64:ff9b:1::a00:1', '2001:0:4136:e378:8000:63bf:3fff:fdd2', '198.18.0.1', '198.19.255.255', '192.0.0.8']) expect(privateAddress(ip), ip).toBe(true);
  });
  it('allows public addresses beside them', () => {
    for (const ip of ['198.20.0.1', '192.0.1.1', '2001:4860:4860::8888', '2606:4700:4700::1111', '8.8.8.8']) expect(privateAddress(ip), ip).toBe(false);
  });
});
