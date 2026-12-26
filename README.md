# btg_shared

What the BTG repositories share: their CI jobs, and the rules and skills of Claude.

- [CI jobs](#ci-jobs)
- [Claude rules and skills](#claude-rules-and-skills)
- [Pipelines](https://github.com/Radjquit/btg_infra/blob/main/docs/PIPELINES.md): what runs in each repository, in `btg_infra`

## CI jobs

`btg_back`, `btg_front` and `btg_infra` only have a `pipeline.yml` that calls the jobs of this repository.

- `.github/workflows`: the jobs, as reusable workflows. GitHub only accepts them in this folder, without subfolders.
- `ci`: the steps used inside those jobs, as composite actions. `release-board` is a Node script with its tests: `node --test ci/release-board/release-board.test.mjs`.

The other repositories call everything at `@main`: a change merged here applies to their next run, with nothing to change on their side. A mistake merged here also breaks all of them, so go through a pull request.

To try a change before merging it, point the `uses:` of a draft pull request in another repository to your branch instead of `main`. The workflows here also call the actions in `ci` at `@main`, so point those to your branch too, and put `main` back before merging.

## Claude rules and skills

Claude reads its instructions from files. The ones shared by the four repositories are here, so that they are versioned and reviewed like code:

- `CLAUDE.md`: the rules that always apply.
- `.claude/skills`: one guide per kind of work, read only when it is needed. For example, `implement` describes how to work on a ticket.

The three other repositories also have their own `CLAUDE.md`. The `front`, `back` and `infra` skills are in the repository they describe.

### Set up your computer

Claude Code only looks for instructions in some folders, and `btg_shared` isn't one of them when you work in another repository. Do this once, on Windows, to make it find them:

1. Clone the four repositories next to each other, with their GitHub names:

   ```text
   btg/
     CLAUDE.md      <- created in step 2
     btg_back/
     btg_front/
     btg_infra/
     btg_shared/
   ```

2. In the `btg` folder, create a `CLAUDE.md` with only this text. It loads the shared rules in the four repositories. Claude Code asks you once to approve it.

   ```markdown
   The rules are in btg_shared/CLAUDE.md. Read that file if it isn't loaded below.

   @btg_shared/CLAUDE.md
   ```

3. In `btg_shared`, run this script. It adds links to the shared skills in your user folder (`.claude\skills`), where Claude Code always looks.

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1
   ```

To check it, start Claude Code in `btg_back` and type `/implement`: the command must exist.

After that, a `git pull` in `btg_shared` updates the rules and the skills. Run the script again only when a new skill is added.
