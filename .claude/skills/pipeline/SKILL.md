---
name: pipeline
description: Rules for changing BTG GitHub Actions workflows, reusable jobs, composite actions, releases or image scans, in any of the four repositories.
---

# Change a pipeline

Read `docs/cicd/pipelines.md` in `btg_infra` first: it explains what runs, when, and how a commit reaches the VPS. In `btg_shared`, `docs/ci/pipeline-jobs.md` describes each job and `docs/ci/ci-actions.md` each action. Update them when the behaviour changes.

## Where to make the change

- What a job does: `btg_shared`, in `.github/workflows` (reusable workflows) or `ci` (composite actions).
- Which jobs run, in which order and when: the `pipeline.yml` of the repository.
- Release and deployment: `release.yml` and `deploy.yml` in `btg_infra`.

## Rules

- `btg_shared` is called at `@main`. A merged change applies at once to every repository, so keep it compatible with the pipelines that already call it. A new required input or a new permission breaks them.
- When a job needs a new permission, grant it in the callers first, then use it in `btg_shared`.
- In a new workflow, set `permissions: {}` at the top, and give each job only what it needs.
- Pin third-party actions to a full commit SHA, with the version as a comment. Dependabot updates them.
- Never write an untrusted value, such as a branch name or a pull request title, directly in a `run:` script. Pass it through `env:`.
- The required check on `main` is **CI result**. Add a new job to its `needs` if its failure must block the pull request.
- The last stage of a Dockerfile is named `final`. The pipeline relies on it.
- The Java and Node versions come from the Dockerfiles. Don't write them in a workflow.

## Check the change

- For `release-board`, run `node --test ci/release-board/release-board.test.mjs`.
- For a shared job, try it from a draft pull request in another repository that points to your branch. `docs/ci/overview.md` in `btg_shared` explains how. Put `main` back before merging.
- Never start Release or Deploy yourself. The developer does it.
