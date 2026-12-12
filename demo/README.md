# Backlog and prototype lab

This sample uses a fictional device firmware project. It has a separate ticket list and Git history. It cannot change the dotvibe project plan or any GitHub repository.

## Offline walkthrough

Open [backlog.html](backlog.html) in a browser. Changes last until the page reloads. Git operations are simulated. Move a release, move a ticket with the arrows and switch on **My tickets**. Julien is the only active sample identity. Observe how the blocked Immediate ticket DV-057 stays visible while DV-054 is the next eligible task. Clear the personal filter to restore ordering controls.

## Real local worktrees

Use Git with worktree support and a recent Node.js release. The sample was tested with Node.js 24 and Git 2.56 on Linux. From the extracted project root, run the following command and open the loopback address printed in the terminal.

```sh
node demo/start.mjs
```

1. Choose **＋ Prototype**, describe an experiment and select a target release or **Unscheduled**. Copy the worktree path shown on the ticket.
2. Open that folder in a terminal or editor. Edit `settings.txt`. For example, change `button_debounce_ms=40` to `button_debounce_ms=25`. Save and refresh the ticket. Inspect the diff.
3. Save a draft specification. Abandon the experiment with a reason. The history, branch and working files remain available. Find the closed ticket and reopen it.
4. Commit the change inside that worktree. Substitute the current ticket ID if it differs from DV-059.

```sh
git add -- settings.txt
git commit -m "Try a shorter debounce interval" -m "Ticket: DV-059"
```

5. Refresh, inspect the new revision and choose **Integrate**. Confirm the conclusion. Only the sample repository’s local `main` advances, using a fast-forward merge. Both working trees must be clean and the reviewed revision must still match. No external service receives the change.

Use Ctrl+C to stop the server. Data remains in `.dotvibe-demo-v03` in the current OS user’s home directory. That folder contains the sample repository, worktrees and `backlog.json`. Keep the same location to resume. Never point it at another project. Use one server at a time. If it stops during a write, inspect the saved state and any remaining lock before retrying. Avoid concurrent Git changes during integration.

## Limits

This is a local example of a new manual ticket. It does not connect to a real worker fleet, launch agents, port an existing ticket, publish a proposed spec, pick individual hunks, open a pull request, enforce production review rules or delete worktrees. A worktree isolates working files and shares a Git repository. It is not a security sandbox.

Run `node --test demo/test-app.mjs demo/test-git.mjs` from the project root. Temporary test repositories are isolated from the persistent lab directory.
