# dotvibe

A lightweight agentic orchestrator for custom software development processes.

## Run locally

Use Node.js 22 or later. From the repository root, install the dependencies
and put this checkout's executable first on your shell's path.

```sh
npm ci
export PATH="$PWD/bin:$PATH"
dotvibe install
```

From any project folder, run `dotvibe init` once, then `dotvibe`. The latter
opens the folder in the default browser. Run it outside a registered folder
to open **Home**. Use `dotvibe --no-open` to print a private link instead.
Keep the link private because it grants access to the local workspace.

The project registry persists in `~/.config/dotvibe/projects.json`. While
running, the daemon keeps its private connection details in
`$XDG_RUNTIME_DIR/dotvibe/daemon.json`. If `XDG_RUNTIME_DIR` is missing or
relative, dotvibe uses `~/.cache/dotvibe/daemon.json`.

`dotvibe stop` stops the daemon and removes the connection file. The next
command starts it again and creates a fresh file.
Set `DOTVIBE_HOME` to a separate absolute directory before installation to run
an isolated workspace with its own registry and runtime subdirectory.

## Tests

```sh
npm test
npx playwright install chromium --only-shell
npm run test:browser
```

Tests use temporary projects and isolated daemons. For design details, see
the [specification](doc/spec/v1.md) and [architecture](doc/arch/v1.md).
