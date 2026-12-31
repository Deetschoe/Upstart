/**
 * Gives memory back at once that nothing will read again. Dropped, it would stand about until the
 * browser next tidies up, and while a city loads that is hundreds of megabytes.
 */
export function giveBack(buffer: ArrayBufferLike | undefined): void {
  const spent = buffer as (ArrayBuffer & { transfer?(length: number): ArrayBuffer }) | undefined;
  // Older browsers cannot, and tidy up when they do.
  if (spent !== undefined && spent.byteLength > 0) spent.transfer?.(0);
}
