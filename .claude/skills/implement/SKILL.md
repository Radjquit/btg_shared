---
name: implement
description: Work on a BTG ticket step by step, with the developer validating the specification, interfaces, tests, implementation and documentation. Use when the developer wants to start or continue a ticket. This is the default process.
---

# Implement a ticket step by step

Follow these steps in order. A **STOP** means: end your turn, show the developer what you did, and wait for an explicit "validated" before the next step.

To move a ticket on the board, use the commands in [board.md](board.md).

For a small ticket, you can suggest `implement-fast`. The developer chooses.

## 1. Explain the need

- Read the ticket: `gh issue view <number> --repo Radjquit/<repository>`.
- Explain in plain words who needs what, and why. Ask about anything unclear.
- Once the developer agrees, replace the description of the ticket with that explanation.

## 2. Write the specification together: STOP

- Agree on the expected behaviour, inputs and outputs, edge cases, errors, and what is out of scope.
- Add the agreed specification to the ticket description.
- **STOP.** Once it is validated, move the ticket to **Ready** on the board.

## 3. Create the branch

- From an up-to-date `main`, create `feature/<repository>-<ticket number>-<short summary>`.
  - `<repository>` is the one that holds the ticket: `btg_back`, `btg_front`, `btg_infra` or `btg_shared`.
  - `<short summary>` comes from the ticket title, in lowercase words separated by hyphens.
  - Example: `feature/btg_back-12-add-healthcheck`.
- If the ticket changes several repositories, use the same branch name in each.
- Move the ticket to **In progress**.
- Read the skill of each area you are about to change: `front`, `back`, `infra`, `pipeline` or `write-docs`.

## 4. Write the interfaces: STOP

If the ticket has no application code, go directly to step 6.

- Write only signatures, types, DTOs, routes and contracts. No logic.
- **STOP.**

## 5. Write the tests: STOP

- Write the tests from the specification, against the validated interfaces.
- Run them, and show that they fail for the right reason.
- **STOP.**

## 6. Implement: STOP

- Write the implementation until the tests pass. Ask before changing a validated test or interface.
- Update the documentation that the change makes wrong.
- Run the format, lint and test commands of the repository.
- **STOP.**

## 7. Document the feature: STOP

- Once the implementation is validated, ask the developer if the feature needs documentation. Say what you would document and where, or why you think it needs none.
- **STOP** until they answer. If the answer is no, go to step 8.
- If it is yes, read the `write-docs` skill, write the documentation, and show it. **STOP.**

## 8. Open the pull request

The validation of step 6 is the OK to commit and push, once step 7 is finished.

- Commit, then push the branch. Start the commit message and the pull request title with the ticket, for example `btg_back-12: Add the health check`.
- Open a pull request to `main` with `Closes #<ticket number>`. If the ticket is in another repository, write `Closes Radjquit/<repository>#<ticket number>`. With several pull requests, write it in each one: the release uses these links to know which code belongs to the ticket. The first merge closes the ticket, so ask the developer to merge them all before the next release.
- Move the ticket to **In review**. Don't merge.

## 9. Clean up after the merge

Once the developer has merged every pull request of the ticket, bring the local folders up to date. In each of the four repositories:

- Run `git status` first. If there are uncommitted changes, leave that repository as it is and tell the developer.
- Otherwise, run `git switch main`, then `git pull --ff-only`.
