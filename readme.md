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

## Create a workflow

1. Open a project, choose **Agent**, and save the supervisor's Markdown
   instructions in `.vibe/agents/project/AGENT.md`.
2. Select **Add step**. Give each card a title. Each exit pairs its condition
   with the destination. Select the exit or its arrow to edit what the agent
   should do when that condition is met. Suggestions update until you edit
   the text yourself.
3. Choose **Save workflow** to write the graph to `.vibe/skills.md`. The V1
   editor supports one linear path through the graph.
4. Choose **Start**, then **Copy**. Paste the prompt into an agent running
   in the project root with access to both files. dotvibe starts no agent
   and requires no provider account.

## Tests

```sh
npm test
npx playwright install chromium --only-shell
npm run test:browser
```

Tests use temporary projects and isolated daemons. For design details, see
the [specification](doc/spec/v1.md) and [architecture](doc/arch/v1.md).
