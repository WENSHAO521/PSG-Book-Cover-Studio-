/**
 * 已移除的內建 ICC：ECI 舊檔（eci-…）與 1.x Amethyst 候選（psg-open-v1-…）。
 * 先前選過這些的瀏覽器不會被靜默換成別的分色條件，而是提示改選 PSG 自建描述檔。
 */
export const isRetiredIccId = (id: string) => id.startsWith('eci-') || id.startsWith('psg-open-v1-');
/** Never silently select a replacement when a profile is retired or unavailable. */
export function selectedIcc<T extends {id:string}>(profiles: readonly T[], id:string): T | null {
  return profiles.find(p=>p.id===id) ?? null;
}
