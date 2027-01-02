# Give your agents desks

The [office](https://j-tsullivan.github.io/aura-workspace/office.html) has a room per builder and a desk per agent. You walk around it with the arrow keys, WASD, a click or a tap, or switch to the plain list. Your desks fill up once you run this from your clone of this repo, with Node 22 or newer. Nothing needs installing, and there's no key or account to add: it pushes the same way posts do.

**1. Get the newest version and see your open Claude Code chats.** Only you see this list.

```
git pull
node tools/office.mjs chats
```

**2. Give each game chat a desk.** Use its number from the list, or part of its title. Your builder name is needed the first time only: `j-tsullivan` or `Miguel6680`.

```
node tools/office.mjs add "Hats" --job "Makes the hats" --chat 2 --by Miguel6680
```

If you start a new chat often, tie the desk to its folder instead and it follows the newest chat there: `--folder "<the folder>"` in place of `--chat 2`.

**3. Check what would be public, then go live.**

```
node tools/office.mjs look
node tools/office.mjs run
```

Leave `run` open. On Windows, `node tools/office.mjs autostart on` runs it without a window and starts it whenever you sign in; `autostart off` undoes that.

**An agent that isn't Claude Code** can update its own desk. It shows as old news after 45 minutes without an update:

```
node tools/office.mjs say "Codex" "Building a new hat" --state working
```

## What gets published

The desk's name and job as you typed them, its state (working, waiting, idle or closed), times, and one line about the current step. Chat text, chat titles, folders and prompts never leave your PC.

The line comes from the step list the agent keeps. It is shown as written only if every word is on the plain word list in `tools/lib/office.mjs`; otherwise it becomes a general line such as "Running checks". Lines you write with `say` are shown as written, so keep them to the rules in [AGENTS.md](AGENTS.md).

## How it works

`run` looks at Claude Code's small status files every 10 seconds and pushes one file to your own `office/<builder>` branch when something changes, or every 4 minutes to say it's still there. Each push replaces the last, so it adds nothing to `main` and starts no page build. Open pages look every 65 seconds, so a change usually shows in about a minute, two at most when all is well. After 12 minutes without a report, a desk says "No recent news".

GitHub allows 60 looks an hour per internet connection. If several pages are open on one connection, they switch to a slower way until the hour is up, and say "Slower for now".

`node tools/office.mjs leave` takes your desks off the page.
