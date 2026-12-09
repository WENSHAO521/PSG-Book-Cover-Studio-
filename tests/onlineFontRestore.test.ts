import {it,expect,vi} from 'vitest';
import {ensureFont,retainRestoredOnlineFont,onlineFontVersion} from '../src/core/fontLoader';
import {acquireOnlineFont,type FontLease} from '../src/core/onlineFontRuntime';
vi.mock('../src/core/onlineFontRuntime',()=>({acquireOnlineFont:vi.fn()}));
const pin={integrity:'sha512-'+'A'.repeat(86)+'==',manifestSha256:'a'.repeat(64)};
const lease=(id:string,manifestSha256=pin.manifestSha256)=>({admission:{id,...pin,manifestSha256,assetCount:1,verifiedAt:1},release:vi.fn()} as unknown as FontLease);
it('retains restored runtime and notifies only after matching admission',async()=>{
  const id='online:s:restore-test:1.0.0';
  const acquire=vi.mocked(acquireOnlineFont);
  acquire.mockRejectedValueOnce(Error('missing'));
  await ensureFont(id);
  expect(onlineFontVersion(id)).toBe(0);
  const restored=lease(id);
  acquire.mockResolvedValueOnce(restored);
  await retainRestoredOnlineFont(id,pin,new AbortController().signal);
  expect(onlineFontVersion(id)).toBeGreaterThan(0);
  expect(restored.release).not.toHaveBeenCalled();
  const count=acquire.mock.calls.length;
  await ensureFont(id);
  expect(acquire).toHaveBeenCalledTimes(count);
});
it('releases mismatched resources without announcing recovery',async()=>{
  const id='online:s:restore-mismatch:1.0.0';
  const wrong=lease(id,'b'.repeat(64));
  vi.mocked(acquireOnlineFont).mockResolvedValueOnce(wrong);
  await expect(retainRestoredOnlineFont(id,pin,new AbortController().signal)).rejects.toThrow(/不一致/);
  expect(wrong.release).toHaveBeenCalledOnce();
  expect(onlineFontVersion(id)).toBe(0);
});
