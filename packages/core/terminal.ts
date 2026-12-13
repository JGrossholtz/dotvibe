import { closeSync, constants, fstatSync, openSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { isatty } from 'node:tty';
import { fileURLToPath } from 'node:url';
import { Problem } from './errors.js';

const cli = fileURLToPath(new URL('../../apps/cli/dotvibe.js', import.meta.url));

// Attach only to this user's waiting CLI process. The HTTP client never supplies an executable or a device path.
export function terminalDevice(pid: unknown, ticket: string, run: string) {
  if (!Number.isSafeInteger(pid) || Number(pid) < 1) throw new Problem('invalidRequest');
  const proc = '/proc/' + pid;
  let fd: number | undefined;
  try {
    if (readlinkSync(proc + '/exe') !== process.execPath) throw Error();
    const args = readFileSync(proc + '/cmdline', 'utf8').split('\0');
    if (realpathSync(resolve(proc + '/cwd', args[1]!)) !== realpathSync(cli)
        || args[2] !== 'ticket' || args[3] !== 'attach' || args[4] !== ticket
        || args[5] !== '--run' || args[6] !== run) throw Error();
    const path = readlinkSync(proc + '/fd/0');
    if (!/^\/dev\/pts\/\d+$/.test(path) || readlinkSync(proc + '/fd/1') !== path) throw Error();
    fd = openSync(path, constants.O_RDWR | constants.O_NOCTTY | constants.O_NOFOLLOW);
    if (!isatty(fd) || fstatSync(fd).uid !== process.getuid?.() || readlinkSync(proc + '/fd/0') !== path) throw Error();
    return fd;
  } catch {
    if (fd !== undefined) closeSync(fd);
    throw new Problem('terminalRequired');
  }
}
