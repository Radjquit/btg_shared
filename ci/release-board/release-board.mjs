// Links the tickets of a release to its version, and cleans the board.
//
//   node release-board.mjs check             prints what a release would do, changes nothing
//   node release-board.mjs update <version>  applies it for the version just released
//
// Environment: GITHUB_SHA (released commit of btg_infra), BOARD_TOKEN (board, milestones
// and tickets) and GH_TOKEN (GitHub Release).

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Where everything is. Renaming a column on the board means changing it here too. */
export const CONFIG = {
  owner: 'Radjquit',
  projectNumber: 4,
  infraRepo: 'btg_infra',
  doneColumn: 'Done (main merge)',
  previousColumn: 'Previous Release',
};

/**
 * A merged pull request that closes a ticket.
 * @typedef {object} PullRequest
 * @property {string} repo e.g. "btg_back"
 * @property {number} number
 * @property {string} mergeCommit full SHA
 * @property {boolean} changesDockerfile
 */

/**
 * @typedef {object} Ticket
 * @property {string} repo
 * @property {number} number
 * @property {string} title
 * @property {string} url
 * @property {'OPEN' | 'CLOSED'} state
 * @property {'COMPLETED' | 'NOT_PLANNED' | 'DUPLICATE' | 'REOPENED' | null} stateReason
 * @property {string | null} milestone title of its milestone, e.g. "v1.1.0"
 * @property {PullRequest[]} pullRequests
 */

/**
 * @typedef {object} Card
 * @property {string} itemId
 * @property {string} title
 * @property {string | null} column
 * @property {Ticket | null} ticket null for a card that isn't a ticket, such as a draft
 */

/**
 * The cards that are not archived, and the ids needed to change them.
 * @typedef {object} Board
 * @property {string} projectId
 * @property {string} statusFieldId
 * @property {string} previousColumnId
 * @property {Card[]} cards
 */

/**
 * What a release contains.
 * @typedef {object} Release
 * @property {string | null} version null during "check": the version doesn't exist yet
 * @property {string} commit released commit of btg_infra
 * @property {string} backSha
 * @property {string} frontSha
 * @property {string} infraSha
 */

/**
 * What to do with the cards. A card in none of the lists is left alone.
 * @typedef {object} Plan
 * @property {Card[]} release to link to the version and move to "Previous Release"
 * @property {Card[]} archive
 * @property {Card[]} waiting merged, but not in this release yet
 * @property {string[]} warnings
 */

/**
 * Tells whether `commit` is included in `target`, in a repository.
 * @callback Contains
 * @param {string} repo
 * @param {string} commit
 * @param {string} target
 * @returns {Promise<boolean>}
 */

/**
 * The calls to GitHub. The tests replace it with a fake one.
 * @typedef {object} GitHub
 * @property {() => Promise<Board>} readBoard fails if the token or a column is missing
 * @property {(commit: string) => Promise<string>} readVersionsFile content of versions.env at that commit
 * @property {() => Promise<string>} latestVersion
 * @property {Contains} contains
 * @property {(repo: string, version: string, numbers: number[]) => Promise<void>} linkTickets
 *   creates the milestone or reuses it, assigns the tickets, closes the milestone
 * @property {(board: Board, card: Card) => Promise<void>} archiveCard
 * @property {(board: Board, card: Card) => Promise<void>} moveToPrevious
 * @property {(version: string) => Promise<string>} readReleaseNotes
 * @property {(version: string, notes: string) => Promise<void>} writeReleaseNotes
 */

// --- Decisions: no network ---

/**
 * Reads the three SHAs of versions.env. Fails if one is missing or isn't a full SHA.
 * @param {string} text
 * @returns {{ backSha: string, frontSha: string, infraSha: string }}
 */
export function parseVersions(text) {
  const read = (name) => {
    const sha = text.match(new RegExp(`^${name}=([0-9a-f]{40})\\s*$`, 'm'))?.[1];
    if (!sha) throw new Error(`versions.env has no full SHA for ${name}`);
    return sha;
  };
  return { backSha: read('BACK_SHA'), frontSha: read('FRONT_SHA'), infraSha: read('INFRA_SHA') };
}

/**
 * The commits of its repository that must include the pull request for it to be released.
 * Empty for btg_shared. Fails for a repository that isn't part of a release.
 * @param {PullRequest} pullRequest
 * @param {Release} release
 * @returns {string[]}
 */
export function requiredTargets(pullRequest, release) {
  switch (pullRequest.repo) {
    case 'btg_back':
      return [release.backSha];
    case 'btg_front':
      return [release.frontSha];
    case 'btg_infra':
      // A new Nginx image is only in the release once INFRA_SHA points to it.
      return pullRequest.changesDockerfile ? [release.commit, release.infraSha] : [release.commit];
    case 'btg_shared':
      return []; // its jobs are called at @main
    default:
      throw new Error(`${pullRequest.repo} is not part of a release`);
  }
}

/**
 * Sorts the cards of the two "done" columns.
 * @param {Board} board
 * @param {Release} release
 * @param {Contains} contains
 * @returns {Promise<Plan>}
 */
export async function planRelease(board, release, contains) {
  const plan = { release: [], archive: [], waiting: [], warnings: [] };
  for (const card of board.cards) {
    if (card.column === CONFIG.previousColumn) {
      if (!isOfVersion(card, release.version)) plan.archive.push(card);
    } else if (card.column === CONFIG.doneColumn) {
      await planDoneCard(card, release, contains, plan);
    }
  }
  return plan;
}

/** Puts one card of "Done (main merge)" in the right list of the plan. */
async function planDoneCard(card, release, contains, plan) {
  const { ticket } = card;
  const leave = (reason) => plan.warnings.push(`${labelOf(card)} ${reason}: left on the board`);

  if (!ticket) return leave('is not a ticket');
  if (ticket.state !== 'CLOSED') return leave('is still open');
  if (ticket.stateReason === 'NOT_PLANNED' || ticket.stateReason === 'DUPLICATE') {
    return plan.archive.push(card);
  }

  let needed;
  try {
    needed = ticket.pullRequests.flatMap((pullRequest) =>
      requiredTargets(pullRequest, release).map((target) => [
        pullRequest.repo,
        pullRequest.mergeCommit,
        target,
      ]),
    );
  } catch (error) {
    return leave(`can't be checked (${error.message})`);
  }
  for (const [repo, commit, target] of needed) {
    if (!(await contains(repo, commit, target))) return plan.waiting.push(card);
  }
  return plan.release.push(card);
}

/** During "check" the version doesn't exist yet, so no card is of that version. */
const isOfVersion = (card, version) => version !== null && card.ticket?.milestone === version;

const nameOf = (ticket) => `${ticket.repo}#${ticket.number}`;
const labelOf = (card) => (card.ticket ? `${nameOf(card.ticket)} ${card.title}` : `"${card.title}"`);

const TICKETS_START = '<!-- tickets -->';
const TICKETS_END = '<!-- /tickets -->';

/**
 * Adds the list of tickets to the notes of a GitHub Release, or replaces the one already there.
 * @param {string} notes
 * @param {Ticket[]} tickets
 * @returns {string}
 */
export function withTickets(notes, tickets) {
  const list = tickets.map((ticket) => `- [${nameOf(ticket)}](${ticket.url}) ${ticket.title}`);
  if (!list.length) list.push('No ticket in this release.');
  const section = [TICKETS_START, '## Tickets', '', ...list, TICKETS_END].join('\n');

  const start = notes.indexOf(TICKETS_START);
  const end = notes.indexOf(TICKETS_END);
  if (start === -1 || end < start) return `${notes.trimEnd()}\n\n${section}\n`;
  return notes.slice(0, start) + section + notes.slice(end + TICKETS_END.length);
}

// --- Commands ---

/**
 * Prints what a release of this commit would do. Changes nothing.
 * @param {GitHub} github
 * @param {string} commit
 * @returns {Promise<Plan>}
 */
export async function check(github, commit) {
  const { plan } = await prepare(github, commit, null);
  return plan;
}

/**
 * Links the tickets, archives the old cards, moves the new ones, then completes the release notes.
 * Fails if the version isn't the latest one. Can run again after a failure.
 * @param {GitHub} github
 * @param {string} commit
 * @param {string} version
 * @returns {Promise<Plan>}
 */
export async function update(github, commit, version) {
  if (!version) throw new Error('The version is missing');
  const latest = await github.latestVersion();
  if (version !== latest) {
    throw new Error(`${version} is not the latest version, which is ${latest}`);
  }
  const { board, plan } = await prepare(github, commit, version);

  // Linking comes first: a second run recognises the cards of this version by their milestone.
  for (const [repo, numbers] of numbersByRepo(plan.release)) {
    await github.linkTickets(repo, version, numbers);
  }
  for (const card of plan.archive) await github.archiveCard(board, card);
  for (const card of plan.release) await github.moveToPrevious(board, card);

  // After a failure, some cards of this version may already be in "Previous Release".
  const alreadyMoved = board.cards.filter(
    (card) => card.column === CONFIG.previousColumn && isOfVersion(card, version),
  );
  const tickets = [...alreadyMoved, ...plan.release].map((card) => card.ticket);
  const notes = await github.readReleaseNotes(version);
  await github.writeReleaseNotes(version, withTickets(notes, tickets));
  return plan;
}

/** Reads everything, then decides and prints the plan. */
async function prepare(github, commit, version) {
  const board = await github.readBoard();
  const shas = parseVersions(await github.readVersionsFile(commit));
  const plan = await planRelease(board, { version, commit, ...shas }, github.contains);
  print(plan);
  return { board, plan };
}

function numbersByRepo(cards) {
  const numbers = new Map();
  for (const { ticket } of cards) {
    numbers.set(ticket.repo, [...(numbers.get(ticket.repo) ?? []), ticket.number]);
  }
  return numbers;
}

function print(plan) {
  const list = (title, cards) => {
    console.log(`${title}: ${cards.length}`);
    for (const card of cards) console.log(`  - ${labelOf(card)}`);
  };
  list(`Released, to move to "${CONFIG.previousColumn}"`, plan.release);
  list('To archive', plan.archive);
  list('Merged, but not in this release yet', plan.waiting);
  for (const warning of plan.warnings) console.log(`::warning::${warning}`);
}

// --- GitHub ---

const BOARD_QUERY = `
  query ($owner: String!, $number: Int!, $cursor: String) {
    user(login: $owner) {
      projectV2(number: $number) {
        id
        field(name: "Status") { ... on ProjectV2SingleSelectField { id options { id name } } }
        items(first: 50, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            isArchived
            status: fieldValueByName(name: "Status") {
              ... on ProjectV2ItemFieldSingleSelectValue { name }
            }
            content {
              ... on DraftIssue { title }
              ... on PullRequest { title }
              ... on Issue {
                title
                number
                url
                state
                stateReason
                repository { name }
                milestone { title }
                closedByPullRequestsReferences(first: 20, includeClosedPrs: true) {
                  nodes {
                    number
                    merged
                    mergeCommit { oid }
                    repository { name }
                    files(first: 100) { nodes { path } }
                  }
                }
              }
            }
          }
        }
      }
    }
  }`;

const ARCHIVE_MUTATION = `
  mutation ($projectId: ID!, $itemId: ID!) {
    archiveProjectV2Item(input: { projectId: $projectId, itemId: $itemId }) { item { id } }
  }`;

const MOVE_MUTATION = `
  mutation ($projectId: ID!, $itemId: ID!, $fieldId: ID!, $columnId: String!) {
    updateProjectV2ItemFieldValue(input: {
      projectId: $projectId
      itemId: $itemId
      fieldId: $fieldId
      value: { singleSelectOptionId: $columnId }
    }) { projectV2Item { id } }
  }`;

/**
 * @param {{ boardToken: string, releaseToken: string }} tokens
 * @returns {GitHub}
 */
export function createGitHub(tokens) {
  const { owner, projectNumber, infraRepo } = CONFIG;
  const api = apiClient(tokens.boardToken);
  const releaseApi = apiClient(tokens.releaseToken);
  const findRelease = (version) =>
    releaseApi.rest('GET', apiPath`/repos/${owner}/${infraRepo}/releases/tags/${version}`);

  return {
    async readBoard() {
      await checkScopes(api);
      const cards = [];
      let project;
      let cursor = null;
      do {
        const data = await api.graphql(BOARD_QUERY, { owner, number: projectNumber, cursor });
        project = data.user?.projectV2;
        if (!project) throw new Error(`The token can't read project ${projectNumber} of ${owner}`);
        const { nodes, pageInfo } = project.items;
        cards.push(...nodes.filter((item) => !item.isArchived).map(toCard));
        cursor = pageInfo.hasNextPage ? pageInfo.endCursor : null;
      } while (cursor);

      const columnId = (name) => {
        const column = project.field?.options?.find((option) => option.name === name);
        if (!column) throw new Error(`The board has no "${name}" column`);
        return column.id;
      };
      columnId(CONFIG.doneColumn);
      const previousColumnId = columnId(CONFIG.previousColumn);
      return { projectId: project.id, statusFieldId: project.field.id, previousColumnId, cards };
    },

    async readVersionsFile(commit) {
      const path = apiPath`/repos/${owner}/${infraRepo}/contents/versions.env?ref=${commit}`;
      const { content } = await api.rest('GET', path);
      return Buffer.from(content, 'base64').toString('utf8');
    },

    async latestVersion() {
      const tags = await releaseApi.list(apiPath`/repos/${owner}/${infraRepo}/tags`);
      const versions = tags.map((tag) => tag.name).filter((name) => /^v\d+\.\d+\.\d+$/.test(name));
      if (!versions.length) throw new Error(`${infraRepo} has no version`);
      return versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
    },

    async contains(repo, commit, target) {
      const path = apiPath`/repos/${owner}/${repo}/compare/${commit}...${target}?per_page=1`;
      const { status } = await api.rest('GET', path);
      return status === 'ahead' || status === 'identical';
    },

    async linkTickets(repo, version, numbers) {
      const path = apiPath`/repos/${owner}/${repo}/milestones`;
      const milestones = await api.list(`${path}?state=all`);
      const milestone =
        milestones.find(({ title }) => title === version) ??
        (await api.rest('POST', path, { title: version }));
      for (const number of numbers) {
        await api.rest('PATCH', apiPath`/repos/${owner}/${repo}/issues/${number}`, {
          milestone: milestone.number,
        });
      }
      await api.rest('PATCH', `${path}/${encodeURIComponent(milestone.number)}`, { state: 'closed' });
    },

    async archiveCard({ projectId }, { itemId }) {
      await api.graphql(ARCHIVE_MUTATION, { projectId, itemId });
    },

    async moveToPrevious({ projectId, statusFieldId, previousColumnId }, { itemId }) {
      await api.graphql(MOVE_MUTATION, {
        projectId,
        itemId,
        fieldId: statusFieldId,
        columnId: previousColumnId,
      });
    },

    async readReleaseNotes(version) {
      return (await findRelease(version)).body ?? '';
    },

    async writeReleaseNotes(version, notes) {
      const { id } = await findRelease(version);
      await releaseApi.rest('PATCH', apiPath`/repos/${owner}/${infraRepo}/releases/${id}`, { body: notes });
    },
  };
}

/** Turns an item of the board, as GitHub returns it, into a Card. */
function toCard({ id, status, content }) {
  const card = {
    itemId: id,
    title: content?.title ?? 'Untitled',
    column: status?.name ?? null,
    ticket: null,
  };
  if (!content?.closedByPullRequestsReferences) return card; // a draft or a pull request

  const { title, number, url, state, stateReason } = content;
  const pullRequests = content.closedByPullRequestsReferences.nodes
    .filter((pullRequest) => pullRequest.merged)
    .map((pullRequest) => ({
      repo: pullRequest.repository.name,
      number: pullRequest.number,
      mergeCommit: pullRequest.mergeCommit.oid,
      changesDockerfile: pullRequest.files.nodes.some((file) => file.path === 'dockerfile'),
    }));
  card.ticket = {
    repo: content.repository.name,
    number,
    title,
    url,
    state,
    stateReason,
    milestone: content.milestone?.title ?? null,
    pullRequests,
  };
  return card;
}

/** Fails before the release when the token could read the board but not change it. */
async function checkScopes(api) {
  const scopes = await api.scopes();
  if (!scopes.includes('project') || !(scopes.includes('public_repo') || scopes.includes('repo'))) {
    throw new Error('The board token must be a classic token with the scopes project and public_repo');
  }
}

/** Builds an API path. The values are encoded, so none of them can lead to another path. */
const apiPath = (strings, ...values) =>
  String.raw({ raw: strings }, ...values.map((value) => encodeURIComponent(value)));

/** Calls the GitHub API with one token. Every method fails when GitHub answers with an error. */
function apiClient(token) {
  const send = async (method, path, body) => {
    const response = await fetch(`https://api.github.com${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'user-agent': 'release-board',
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`${method} ${path} answered ${response.status}: ${await response.text()}`);
    }
    return response;
  };
  const rest = async (method, path, body) => (await send(method, path, body)).json();

  return {
    rest,
    async list(path) {
      const all = [];
      for (let page = 1; ; page++) {
        const separator = path.includes('?') ? '&' : '?';
        const items = await rest('GET', `${path}${separator}per_page=100&page=${page}`);
        all.push(...items);
        if (items.length < 100) return all;
      }
    },
    async graphql(query, variables) {
      const { data, errors } = await rest('POST', '/graphql', { query, variables });
      if (errors) throw new Error(errors.map((error) => error.message).join('; '));
      return data;
    },
    async scopes() {
      const response = await send('GET', '/rate_limit');
      return (response.headers.get('x-oauth-scopes') ?? '').split(',').map((scope) => scope.trim());
    },
  };
}

// --- Command line ---

async function main([command, version]) {
  const { GITHUB_SHA, BOARD_TOKEN, GH_TOKEN } = process.env;
  for (const [name, value] of Object.entries({ GITHUB_SHA, BOARD_TOKEN, GH_TOKEN })) {
    if (!value) throw new Error(`${name} is missing`);
  }
  const github = createGitHub({ boardToken: BOARD_TOKEN, releaseToken: GH_TOKEN });
  if (command === 'check') await check(github, GITHUB_SHA);
  else if (command === 'update') await update(github, GITHUB_SHA, version);
  else throw new Error(`Unknown command "${command}"`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.log(`::error::${error.message.replaceAll('\n', ' ')}`);
    process.exitCode = 1;
  }
}
