/**
 * Console output for a long-running offline job.
 *
 * Writes straight to `process.stdout` rather than through `console`: the repo's lint
 * config bans `console.log` in source, and a bake that prints a hundred progress lines is
 * exactly the case that rule exists to catch everywhere except here. Routing the whole
 * program through four functions keeps the exception to one file and makes it trivial to
 * pipe the output somewhere else later.
 */

const encoder = new TextEncoder();

function write(stream: NodeJS.WriteStream, text: string): void {
  stream.write(encoder.encode(text));
}

export function info(message: string): void {
  write(process.stdout, `${message}\n`);
}

/** A section heading. Bakes have eight stages and reading the log without them is grim. */
export function heading(message: string): void {
  write(process.stdout, `\n${message}\n${'─'.repeat(message.length)}\n`);
}

/** An indented detail line under the current heading. */
export function detail(message: string): void {
  write(process.stdout, `  ${message}\n`);
}

export function warn(message: string): void {
  write(process.stderr, `warning: ${message}\n`);
}

/** `1234567` becomes `1,234,567`. Every number in the bake report is worth reading. */
export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

/** Bytes as a human-scaled string. The exact byte count always appears alongside. */
export function formatBytes(value: number): string {
  if (value < 1024) return `${String(value)} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}
