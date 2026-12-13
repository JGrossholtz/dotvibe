import { digest } from './board.js';
import { sensitive } from './codex.js';
import { Problem } from './errors.js';
import { git } from './git.js';

const hash = (value: unknown) => digest(JSON.stringify(value));
const unavailable = () => new Problem('selectionUnavailable');

// Pair each file header with Git's unquoted path by position. Never parse names out of a patch.
export function patchSet(path: string, from: string, to: string) {
  const options = ['diff', '--no-ext-diff', '--no-color', '--no-textconv', '--no-renames',
    '--src-prefix=a/', '--dst-prefix=b/', '--diff-algorithm=myers', '--inter-hunk-context=0'];
  const compare = to === '--cached' ? ['--cached', from] : [from, to];
  const patch = git(path, [...options, '--unified=3', '--full-index', ...compare, '--'], {});
  const names = git(path, [...options, '--name-only', '-z', ...compare, '--'], {});
  if (patch === null || names === null || sensitive(patch) || /[\u0000\u001b\ufffd]|^Binary files /m.test(patch)) {
    throw unavailable();
  }
  const files = names.split('\0').filter(Boolean);
  const blocks = patch ? patch.split(/^(?=diff --git )/m) : [];
  if (blocks.length !== files.length || files.some(name => /[\x00-\x1f\ufffd\\]/.test(name)
    || /^(?:\.git|\.vibe\/\.local)(?:\/|$)/i.test(name) || sensitive(name))) throw unavailable();
  const hunks = blocks.flatMap((block, index) => {
    const file = files[index]!;
    const [header, ...parts] = block.split(/^(?=@@ )/m);
    // Symlinks, submodules and mode-only changes have no selectable text hunk.
    if (!header || !parts.length || /^(?:old|new) mode |^(?:index .* |.*file mode )(?:120000|160000)$/m.test(header)
        || !/^index [0-9a-f]+\.\.[0-9a-f]+(?: 100(?:644|755))?$/m.test(header)) throw unavailable();
    return parts.map(part => ({ id: hash([from, to, file, header, part]), file, header, patch: part }));
  });
  return { patch, hunks };
}
