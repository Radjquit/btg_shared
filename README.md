# btg_shared

CI jobs shared by `btg_back`, `btg_front` and `btg_infra`. Each of those repositories only has a `pipeline.yml` that calls them.

- `.github/workflows`: the jobs, as reusable workflows. GitHub only accepts them in this folder, without subfolders.
- `ci`: the steps used inside those jobs, as composite actions. `release-board` is a Node script with its tests: `node --test ci/release-board/release-board.test.mjs`.

The other repositories call everything at `@main`: a change merged here applies to their next run, with nothing to change on their side. A mistake merged here also breaks all of them, so go through a pull request.

To try a change before merging it, point the `uses:` of a draft pull request in another repository to your branch instead of `main`. The workflows here also call the actions in `ci` at `@main`, so point those to your branch too, and put `main` back before merging.
