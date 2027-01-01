export const START: string;
export const WHOLE: readonly string[];
export function phoneCity(packed: Uint8Array): Map<string, Buffer>;
export function writePhoneCity(packed: Uint8Array, folder: string): Promise<Map<string, number>>;
