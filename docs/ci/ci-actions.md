# CI actions

This page explains the composite actions of the `ci` folder. An action is a group of steps, used inside the jobs that [Pipeline jobs](pipeline-jobs.md) describes.

| Action | What it does | Used by |
|---|---|---|
| [`ci-result`](#ci-result) | Fails unless every job of a pipeline succeeded | The `pipeline.yml` of each repository |
| [`read-image-version`](#read-image-version) | Reads a version in a Dockerfile | `setup-java` and `setup-node` |
| [`setup-java`](#setup-java) | Installs Java | `java-test.yml`, `java-lint.yml` and `java-sonar.yml` |
| [`setup-node`](#setup-node) | Installs Node and the dependencies | `node-test.yml`, `node-lint.yml` and `node-sonar.yml` |
| [`release-board`](#release-board) | Links the tickets to a release, and cleans the board | `release.yml` |

## ci-result

The last job of each pipeline, "CI result", uses it. It is the check to require on `main`. GitHub accepts a required check that was skipped, so requiring the other jobs directly would let a pull request through without them.

| Input | Content |
|---|---|
| `needs` | Results of the jobs: always `${{ toJSON(needs) }}`. Required. |
| `may-be-skipped` | Ids of the jobs that are allowed to be skipped, separated by spaces. Empty by default. |

It fails if a job failed or was cancelled, or was skipped without being in `may-be-skipped`. Its log shows the result of each job.

## read-image-version

It reads the version in the first `FROM` line that uses an image, so that the pipeline and the image have the same version of Java or Node.

| Input | Content |
|---|---|
| `image` | Name of the image, for example `node`. Required. |
| `dockerfile` | Path of the Dockerfile. `Dockerfile` by default. |

| Output | Content |
|---|---|
| `version` | Version without the variant: `26.15.1` for `node:26.15.1-alpine` |

It fails if no `FROM` line uses this image with a version. The job must check out the repository first.

## setup-java

It prepares the runner to run Maven, in two steps:

1. [`read-image-version`](#read-image-version) reads the version of the `eclipse-temurin` image in the `Dockerfile`.
2. `actions/setup-java` installs this version of Java (Temurin), and restores the Maven dependencies from the cache of GitHub. The cache is saved at the end of the job, and a new one is made when `pom.xml` changes.

The dependencies that aren't in the cache are downloaded later, by the `mvn` command of the job.

It has no input. The job must check out the repository first.

## setup-node

It prepares the runner to run npm, in three steps:

1. [`read-image-version`](#read-image-version) reads the version of the `node` image in the `Dockerfile`.
2. `actions/setup-node` installs this version of Node, and restores the packages already downloaded from the cache of GitHub. The cache is saved at the end of the job, and a new one is made when `package-lock.json` changes.
3. `npm ci --ignore-scripts` installs the exact versions of `package-lock.json` in `node_modules`. It doesn't run the installation scripts of the packages, which could contain harmful code.

It has no input. The job must check out the repository first.

## release-board

It runs `release-board.mjs`, a Node script without dependencies. A ticket is in the release when the code of all its pull requests is in the versions to deploy. The script links it to a milestone named after the version, and moves its card to the column of the previous release. It archives the cards that were there before.

| Input | Content |
|---|---|
| `command` | `check` prints what the release would do and changes nothing. `update` does it. Required. |
| `version` | Version just released, for example `v1.1.0`. Only for `update`. |
| `board-token` | Classic personal access token with the scopes `project` and `public_repo`. Required. |

- It fails if the token is refused, if a column of the board is missing, or if `version` isn't the latest version.
- `update` can run again after a failure: it finishes the work.
- The number of the board and the names of its columns are in `CONFIG`, at the top of `release-board.mjs`. If you rename a column on the board, change it there too.

To test the script, run this at the root of this repository, with Node installed:

```bash
node --test ci/release-board/release-board.test.mjs
```

The tests use a fake GitHub: they need no token, and change nothing on the board.
