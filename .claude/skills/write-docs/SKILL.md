---
name: write-docs
description: Rules for writing, moving or reviewing BTG documentation (README, docs folder, CLAUDE.md, skills). Use whenever a change adds or outdates documentation.
---

# Write the documentation

## Where it goes

| Content | Place |
|---|---|
| What the repository is, and a table of contents of its docs | `README.md` |
| How to do something or how something works, in one repository | `docs` of that repository, one page per subject |
| Anything about the VPS, the deployment or several repositories | `docs` of `btg_infra` |
| Commands and structure that Claude always needs | `CLAUDE.md` of the repository |
| Rules for one kind of work | A skill |
| Why a line of code is there | A comment next to it |

In each `docs` folder, put the page in the subfolder that fits:

| Repository | Subfolders of `docs` |
|---|---|
| `btg_back`, `btg_front` | `installation`: run the application and connect it to the rest. `application`: what it does, and how it works inside. |
| `btg_infra` | `vps`: the server. `cicd`: pipelines, deployment, GitHub and SonarQube Cloud. `application`: how the applications are reached. |
| `btg_shared` | `ci`: the CI jobs and actions. |

- The values used in production (variables, folders, users) are explained in `btg_infra`. The other repositories link to it.
- The `docs` of `btg_shared` don't name or link to the repositories that use it, because others may use it later. Those repositories link to `btg_shared`.
- Write each fact once, and link to it from the other places.
- Add a new page to the table of contents of the README.
- Create a page only when there is something to put in it.

## How to write

- Use simple English, short sentences and the present tense. Say "you" to the reader.
- Start a page with one or two sentences that say what it explains.
- Give the exact command, file or menu. Say how to check that a step worked.
- Use a table to compare, a numbered list for steps in order, and a Mermaid diagram only for a flow that is hard to explain in words.
- Describe what exists today. Planned work belongs in a ticket.
- Don't mention a ticket in a skill or a `CLAUDE.md`: closing a ticket must not make them wrong.
- Never write a password, a token or a private key.

## Before finishing

- Check each command, path and name against the code.
- Check that the links work. After moving or renaming a page or a heading, search the four repositories for links to it.
- Remove what the change made wrong.
- Keep a `CLAUDE.md` under about 60 lines. It is loaded in every session.
