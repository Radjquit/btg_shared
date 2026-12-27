---
name: implement-fast
description: Work on a small BTG ticket with one validation (need and specification) and one question (documentation or not), up to the pull request. Use only when the developer asks for the fast or light process.
---

# Implement a small ticket

One validation, then one question about the documentation before the pull request. The rules for the branch, the pull request and the cleanup are in steps 3, 8 and 9 of the [`implement` skill](../implement/SKILL.md): read them before step 2. The commands to move a ticket are in [board.md](../implement/board.md).

## 1. Need and specification: STOP

- Read the ticket. Explain the need in a few sentences, and propose a short specification: expected behaviour, edge cases, what is out of scope.
- Ask all your questions at once.
- **STOP** until the developer validates. Then write the need and the specification in the ticket description, and move the ticket to **Ready** on the board.

This validation is also the OK to commit, push and open the pull request.

## 2. Build it

1. Create the branch, move the ticket to **In progress**, and read the skill of each area you are about to change.
2. If the ticket has application code, write the tests from the specification, then the code. Otherwise there are no interfaces or tests to write.
3. Update the documentation that the change makes wrong.
4. Run the format, lint and test commands of the repository. Never open a pull request on failing tests without saying so.
5. Tell the developer that the code is ready, and ask if the feature needs documentation. Say what you would document and where, or why you think it needs none. **STOP** until they answer. If the answer is yes, read the `write-docs` skill and write it, without stopping again.
6. Commit, push, open the pull request, and move the ticket to **In review**. Don't merge.
7. Tell the developer what changed, what you checked, and any choice you made that wasn't in the specification.

## 3. Clean up after the merge

Once the developer has merged, switch the four repositories to `main` and pull, as in step 9 of `implement`.

## When to stop anyway

Stop and ask if:

- the ticket turns out to be bigger than the validated specification;
- the change needs a new dependency, or a change to an API, to security or to production that the specification doesn't mention;
- the specification is wrong or contradicts the code.
