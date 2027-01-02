# CI overview

This page explains how the CI jobs of this repository are organised, and how to change one.

A repository that uses these jobs only has a `pipeline.yml`, which says which jobs run, in which order and when. What each job does is here:

- `.github/workflows`: the jobs, as reusable workflows. GitHub only accepts them in this folder, without subfolders. [Pipeline jobs](pipeline-jobs.md) describes each one.
- `ci`: the steps used inside those jobs, as composite actions. [CI actions](ci-actions.md) describes each one.

The other repositories call everything at `@main`: a change merged here applies to their next run, with nothing to change on their side. A mistake merged here also breaks all of them, so go through a pull request.

## Try a change

To try a change before merging it, point the `uses:` of a draft pull request in another repository to your branch instead of `main`. The workflows here also call the actions in `ci` at `@main`, so point those to your branch too, and put `main` back before merging.
