# btg_shared

What the BeeTeaGether repositories share: their CI jobs, and the rules and skills of Claude.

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

- `CLAUDE.md`: the rules for the four repositories, and the list of skills.
- `.claude/skills`: the skills that aren't specific to one repository. The `front`, `back` and `infra` skills are in their own repository.

To set them up on a Windows machine:

1. Clone the four repositories in the same folder: `btg_shared`, `btg_infra`, `btg_back` as `beeteagether_back` and `btg_front` as `beeteagether_front`.
2. In that folder, create a `CLAUDE.md` with this single line. Claude Code asks once to approve the import.

   ```markdown
   @btg_shared/CLAUDE.md
   ```

3. In `btg_shared`, link the skills into your user profile:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\link-skills.ps1
   ```

To check it, start Claude Code in one of the repositories: `/implement` must be in the list of commands. After that, `git pull` in `btg_shared` is enough to update the rules and the skills. Run the script again only when a skill is added.
