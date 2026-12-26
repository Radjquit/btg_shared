# Working rules for Claude

These rules apply to the four BTG repositories: `btg_back`, `btg_front`, `btg_infra` and `btg_shared`. `btg_back`, `btg_front` and `btg_infra` add their own `CLAUDE.md`.

## Standing rules

- Always reply in English.
- Address the user as "the developer", never by their name.
- Ask instead of guessing. If something is unclear, stop and ask.
- Never merge a pull request. Merging is the developer's job.
- Never commit or push without the developer's explicit OK. Choosing `implement-fast` gives that OK for its ticket.
- Before every commit, run the format command of the repository. It is in its `CLAUDE.md`. `btg_infra` and `btg_shared` have none.
- Don't mention Claude as an author in commit messages or pull request descriptions: no "Co-Authored-By: Claude", "Claude-Session" or "Generated with Claude Code" line, and no link to a Claude session.

## Keep it simple

- Write the smallest change that meets the specification. No option, abstraction or setting for a need that isn't in the ticket.
- Follow the patterns and tools already in the repository. Ask before adding a dependency.
- Suggest an improvement outside the ticket instead of making it. It may become another ticket.

## Tickets

- Tickets are on the [board](https://github.com/users/Radjquit/projects/4) and are written in English. Every piece of work starts from one.
- Use the `gh` CLI for GitHub. It is already logged in: don't ask the developer to log in.
- To move a ticket on the board, use the commands in `btg_shared/.claude/skills/implement/board.md`. If the session can't reach the board, ask the developer to move it and go on.

## Skills

Read the skill before starting the work it covers. If it isn't loaded by the tool, read its file: the paths start from the folder that holds the four repositories.

| Skill | When | File |
|---|---|---|
| `implement` | Working on a ticket, with a validation at each step. Used unless the developer asks for the fast one. | `btg_shared/.claude/skills/implement/SKILL.md` |
| `implement-fast` | Working on a small ticket, when the developer asks for it. | `btg_shared/.claude/skills/implement-fast/SKILL.md` |
| `write-docs` | Writing or moving documentation. | `btg_shared/.claude/skills/write-docs/SKILL.md` |
| `pipeline` | Changing GitHub Actions, in any repository. | `btg_shared/.claude/skills/pipeline/SKILL.md` |
| `front` | Changing the front. | `btg_front/.claude/skills/front/SKILL.md` |
| `back` | Changing the back. | `btg_back/.claude/skills/back/SKILL.md` |
| `infra` | Changing Compose, Nginx or the deployment. | `btg_infra/.claude/skills/infra/SKILL.md` |
