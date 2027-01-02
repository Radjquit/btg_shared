# Pipeline jobs

This page explains what each workflow of `.github/workflows` does, what it needs and when it fails. When the jobs run, and in which order, depends on the `pipeline.yml` of the repository that calls them. To change a job, see [CI overview](overview.md).

## Overview

| Workflow | What it does |
|---|---|
| [`java-test.yml`](#tests) | Unit tests of a Java application |
| [`java-lint.yml`](#lint) | Formatting of a Java application |
| [`java-sonar.yml`](#sonar) | SonarQube Cloud analysis of a Java application |
| [`node-test.yml`](#tests) | Unit tests of a Node application |
| [`node-lint.yml`](#lint) | Formatting and linter of a Node application |
| [`node-sonar.yml`](#sonar) | SonarQube Cloud analysis of a Node application |
| [`sonar.yml`](#sonar) | SonarQube Cloud analysis of a repository without tests |
| [`detect-changes.yml`](#detect-changes) | Tells if the `dockerfile` or `versions.env` changed |
| [`docker-image.yml`](#docker-image) | Builds, scans and publishes an image |
| [`bump-versions.yml`](#bump-versions) | Proposes a new image version to deploy |
| [`release.yml`](#release) | Creates a version and updates the board |
| [`test.yml`](#test-of-this-repository) | Tests the scripts of this repository, on its own pull requests. Other repositories can't call it. |

A called workflow never gets more permissions than the job that calls it. The calling job must therefore grant all the permissions listed below, even those of the steps that it skips.

## Tests

| | `java-test.yml` | `node-test.yml` |
|---|---|---|
| Command | `mvn -B test` | `npm test`, with the coverage |
| Reports, in the **Artifacts** of the run | `surefire-reports` and `jacoco-report` | `vitest-reports` and `coverage-report` |
| Inputs and secrets | None | None |
| Permissions | `contents: read` | `contents: read` |
| Fails when | A test fails, or the code doesn't compile | A test fails, or the code doesn't compile |

The reports are also saved when a test fails.

## Lint

| | `java-lint.yml` | `node-lint.yml` |
|---|---|---|
| Commands | `mvn -B spotless:check` | `npm run format:check`, then `npm run lint` |
| Inputs and secrets | None | None |
| Permissions | `contents: read` | `contents: read` |
| Fails when | A file isn't formatted | A file isn't formatted, or the linter finds an error |

To fix the formatting, run the format command of the repository. It is in its `CLAUDE.md`.

## Sonar

| | `java-sonar.yml` | `node-sonar.yml` | `sonar.yml` |
|---|---|---|---|
| Before the analysis | Builds and tests the application, for the coverage | Tests the application, for the coverage | Nothing |
| Project settings | `pom.xml` | `sonar-project.properties` | `sonar-project.properties` |
| Inputs and secrets | None | None | None |
| Permissions | `contents: read`, `id-token: write`, `pull-requests: read` | `contents: read`, `id-token: write`, `pull-requests: read` | `contents: read`, `id-token: write` |
| Fails when | The quality gate fails, or a test fails | The quality gate fails, or a test fails | The quality gate fails |

No token is stored: `id-token: write` lets the job sign in to SonarQube Cloud through GitHub. In SonarQube Cloud, the organization must allow it, with **Enable secretless analysis for GitHub Actions**.

## Detect changes

`detect-changes.yml` compares a pull request with its base branch, or a push with the commit before it. A pipeline uses its outputs to choose which jobs run.

| Output | Value |
|---|---|
| `dockerfile` | `true` when the `dockerfile` changed, otherwise `false` |
| `only-versions` | `true` when only `versions.env` changed, otherwise `false` |

It has no input and no secret, and needs `contents: read`.

## Docker image

`docker-image.yml` has three jobs:

1. **Build & scan** builds the image for each architecture, and looks for vulnerabilities with Trivy. Nothing is published.
2. **Push image** publishes the image on `ghcr.io`, for all the architectures together.
3. **Comment image tags on PR** writes the published tags in a comment of the pull request.

| Input | Content | Default |
|---|---|---|
| `image` | Full name of the image, without a tag. Required. | |
| `dockerfile` | Path of the Dockerfile | `Dockerfile` |
| `architectures` | JSON list of the architectures | `["amd64", "arm64"]` |
| `scan` | Run the first job | `true` |
| `push` | Run the second job, and the third one on a pull request | `true` |
| `tags` | Tags to publish, in the format of `docker/metadata-action` | The commit SHA, the branch, the pull request or the version. On `main`, also `latest` and the number of the run. |

- **Two calls:** a pipeline can call it once with `push: false`, to scan while the tests run, and once with `scan: false`, to publish when everything passed.
- **Secrets:** none. It signs in to `ghcr.io` with the default token of the workflow.
- **Permissions:** `contents: read`, `packages: write`, `security-events: write`, `actions: read` and `pull-requests: write`.
- **Fails when** the image doesn't build, or has a critical or high vulnerability that has a fix. The log of the job lists all the vulnerabilities, and the **Security** tab of the repository shows the blocking ones.
- **Dockerfile:** the last stage must be named `final`. It is rebuilt each time, to get the latest security updates.

## Bump versions

`bump-versions.yml` writes a new SHA in `versions.env`, the file that lists the image versions to deploy, through a pull request. The repository that holds this file is written in the workflow. It closes the pull request already open for the same image, then opens a new one. It never merges.

| Input | Content |
|---|---|
| `variable` | Variable to change: `BACK_SHA`, `FRONT_SHA` or `INFRA_SHA`. Required. |
| `sha` | Full commit SHA, used as the tag of the image. Required. |
| `branch` | Branch of the pull request, for example `bump/nginx`. Required. |

| Secret | Content |
|---|---|
| `app-client-id` | Client ID of the GitHub App. Required. |
| `app-private-key` | Private key of the GitHub App. Required. |

- **Permissions:** none. It uses a token of a GitHub App, because the default token can't write in another repository. The app must be installed on the repository of `versions.env`, with **Contents** and **Pull requests** in Read and write.
- **Fails when** an input has the wrong format, `versions.env` doesn't contain the variable, or GitHub refuses the app.
- If `versions.env` already contains this SHA, it succeeds without opening a pull request.
- **New application:** add its variable to `versions.env`, and to the step **Check the inputs** of this workflow, which refuses the others.

## Release

`release.yml` has three jobs, one after the other:

1. **Check the board** shows what the release will do, and changes nothing. If it fails, nothing is released.
2. **Create the release** creates the next `vX.Y.Z` tag and its GitHub Release, with the merged pull requests.
3. **Update the board** links the released tickets to the version, and cleans the board. If it fails, the release stays: use **Re-run failed jobs** to finish the work.

The first and last jobs use [`release-board`](ci-actions.md#release-board).

| Input | Content |
|---|---|
| `change` | `patch`, `minor` or `major`: the part of the version to increase. Required. |

| Secret | Content |
|---|---|
| `app-client-id` | Client ID of the GitHub App, which creates the tag. Required. |
| `app-private-key` | Private key of the GitHub App. Required. |
| `board-token` | Classic personal access token with the scopes `project` and `public_repo`. Required. |

- **Output:** `version`, the version just released, for example `v1.1.0`.
- **Permissions:** `contents: write`.
- **Fails when** the commit is already released, the GitHub App is refused, or the board can't be read or changed.

## Test of this repository

`test.yml` runs the tests of the `release-board` script on each pull request of this repository. The other workflows have no test: see [how to try a change](overview.md#try-a-change) before merging it.
