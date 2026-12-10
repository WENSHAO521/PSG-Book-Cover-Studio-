/** @psg/lcms-wasm（PSG 重建的 lcms-wasm 1.0.5）沒有附型別，這裡只宣告用到的部分。 */
declare module '@psg/lcms-wasm' {
  export interface LcmsInstance {
    cmsOpenProfileFromMem(bytes: Uint8Array, size: number): number;
    cmsCloseProfile(p: number): void;
    cmsCreate_sRGBProfile(): number;
    cmsCreateLab4Profile(): number;
    cmsFormatterForColorspaceOfProfile(profile: number, bytes: number, isFloat: boolean): number;
    cmsGetProfileInfoASCII(p: number, info: number, lang: string, country: string): string;
    cmsGetColorSpaceASCII(p: number): string | null;
    cmsCreateTransform(input: number, inFormat: number, output: number, outFormat: number, intent: number, flags: number): number;
    cmsDoTransform(t: number, input: Uint8Array, size: number): Uint8Array;
    cmsDeleteTransform(t: number): void;
  }
  export function instantiate(opts?: { locateFile?: (name: string) => string }): Promise<LcmsInstance>;
  export const TYPE_RGB_8: number;
  export const TYPE_CMYK_8: number;
  export const INTENT_PERCEPTUAL: number;
  export const INTENT_RELATIVE_COLORIMETRIC: number;
  export const cmsFLAGS_BLACKPOINTCOMPENSATION: number;
  export const cmsInfoDescription: number;
}
