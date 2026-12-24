// Run with: node --test ci/release-board/release-board.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CONFIG,
  check,
  parseVersions,
  planRelease,
  requiredTargets,
  update,
  withTickets,
} from './release-board.mjs';

const BACK = 'b'.repeat(40);
const FRONT = 'f'.repeat(40);
const INFRA = 'a'.repeat(40);
const COMMIT = 'c'.repeat(40);
const VERSIONS = `# Comment\nBACK_SHA=${BACK}\n# Blank line\nFRONT_SHA=${FRONT}\r\nINFRA_SHA=${INFRA}`;
const RELEASE = {
  version: 'v1.1.0',
  commit: COMMIT,
  backSha: BACK,
  frontSha: FRONT,
  infraSha: INFRA,
};

const pullRequest = (repo, values = {}) => ({
  repo,
  number: 100,
  mergeCommit: `merge-${repo}`,
  changesDockerfile: false,
  ...values,
});

const card = (repo, number, values = {}) => {
  const { column = CONFIG.doneColumn, ...ticket } = values;
  return {
    itemId: `${repo}-${number}`,
    title: `Ticket ${number}`,
    column,
    ticket: {
      repo,
      number,
      title: `Ticket ${number}`,
      url: `https://github.com/Radjquit/${repo}/issues/${number}`,
      state: 'CLOSED',
      stateReason: 'COMPLETED',
      milestone: null,
      pullRequests: [pullRequest(repo)],
      ...ticket,
    },
  };
};

const draft = { itemId: 'draft', title: 'An idea', column: CONFIG.doneColumn, ticket: null };
const board = (...cards) => ({
  projectId: 'project',
  statusFieldId: 'status',
  previousColumnId: 'previous',
  cards,
});
const ids = (cards) => cards.map((c) => c.itemId);
const always = async () => true;
const never = async () => false;

/** A GitHub that keeps everything in memory. `failOn` makes one call fail, once. */
function fakeGitHub(cards, { failOn = null, latest = 'v1.1.0', included = always } = {}) {
  const state = { cards: structuredClone(cards), archived: [], notes: 'Notes', calls: [] };
  let failure = failOn;
  const call = (name, ...args) => {
    const text = [name, ...args].join(' ');
    if (failure === text) {
      failure = null;
      throw new Error(`Failed: ${text}`);
    }
    state.calls.push(text);
  };
  const github = {
    readBoard: async () => board(...structuredClone(state.cards)),
    readVersionsFile: async () => VERSIONS,
    latestVersion: async () => latest,
    contains: included,
    linkTickets: async (repo, version, numbers) => {
      call('link', repo, version, numbers.join(','));
      for (const { ticket } of state.cards) {
        if (ticket?.repo === repo && numbers.includes(ticket.number)) ticket.milestone = version;
      }
    },
    archiveCard: async (_, { itemId }) => {
      call('archive', itemId);
      state.archived.push(itemId);
      state.cards = state.cards.filter((c) => c.itemId !== itemId);
    },
    moveToPrevious: async (_, { itemId }) => {
      call('move', itemId);
      state.cards.find((c) => c.itemId === itemId).column = CONFIG.previousColumn;
    },
    readReleaseNotes: async () => state.notes,
    writeReleaseNotes: async (version, notes) => {
      call('notes', version);
      state.notes = notes;
    },
  };
  return { github, state };
}

// --- parseVersions ---

test('reads the three SHAs of versions.env', () => {
  assert.deepEqual(parseVersions(VERSIONS), { backSha: BACK, frontSha: FRONT, infraSha: INFRA });
});

test('fails when a SHA is missing or not complete', () => {
  assert.throws(() => parseVersions(VERSIONS.replace('BACK_SHA', 'OTHER')), /BACK_SHA/);
  assert.throws(() => parseVersions(VERSIONS.replace(FRONT, 'abc1234')), /FRONT_SHA/);
});

// --- requiredTargets ---

test('gives the commits that must include a pull request', () => {
  const targets = (repo, values) => requiredTargets(pullRequest(repo, values), RELEASE);
  assert.deepEqual(targets('btg_back'), [BACK]);
  assert.deepEqual(targets('btg_front'), [FRONT]);
  assert.deepEqual(targets('btg_infra'), [COMMIT]);
  assert.deepEqual(targets('btg_infra', { changesDockerfile: true }), [COMMIT, INFRA]);
  assert.deepEqual(targets('btg_shared'), []);
});

test('ignores a Dockerfile change outside btg_infra', () => {
  assert.deepEqual(requiredTargets(pullRequest('btg_back', { changesDockerfile: true }), RELEASE), [BACK]);
});

test('fails for a repository that is not part of a release', () => {
  assert.throws(() => requiredTargets(pullRequest('other'), RELEASE), /other/);
});

// --- planRelease ---

test('releases the completed tickets whose code is in the release', async () => {
  const plan = await planRelease(board(card('btg_back', 1), card('btg_shared', 2)), RELEASE, always);
  assert.deepEqual(ids(plan.release), ['btg_back-1', 'btg_shared-2']);
  assert.deepEqual([plan.archive, plan.waiting, plan.warnings], [[], [], []]);
});

test('asks about the merge commit, in the repository of the pull request', async () => {
  const asked = [];
  // btg_infra#1 was closed by a pull request of btg_back.
  const ticket = card('btg_infra', 1, { pullRequests: [pullRequest('btg_back')] });
  await planRelease(board(ticket), RELEASE, async (...args) => asked.push(args) > 0);
  assert.deepEqual(asked, [['btg_back', 'merge-btg_back', BACK]]);
});

test('keeps a merged ticket waiting when its code is not in the release', async () => {
  const plan = await planRelease(board(card('btg_back', 1)), RELEASE, never);
  assert.deepEqual(ids(plan.waiting), ['btg_back-1']);
  assert.deepEqual([plan.release, plan.archive], [[], []]);
});

test('waits until every pull request of the ticket is in the release', async () => {
  const ticket = card('btg_infra', 1, { pullRequests: [pullRequest('btg_back'), pullRequest('btg_front')] });
  const plan = await planRelease(board(ticket), RELEASE, async (repo) => repo === 'btg_back');
  assert.deepEqual(ids(plan.waiting), ['btg_infra-1']);
});

test('waits for the INFRA_SHA bump when the dockerfile changed', async () => {
  const ticket = card('btg_infra', 1, { pullRequests: [pullRequest('btg_infra', { changesDockerfile: true })] });
  const plan = await planRelease(board(ticket), RELEASE, async (_, __, target) => target === COMMIT);
  assert.deepEqual(ids(plan.waiting), ['btg_infra-1']);
});

test('releases a completed ticket that has no pull request', async () => {
  const plan = await planRelease(board(card('btg_infra', 1, { pullRequests: [] })), RELEASE, never);
  assert.deepEqual(ids(plan.release), ['btg_infra-1']);
});

test('archives the tickets closed as not planned or duplicate', async () => {
  const cards = [
    card('btg_back', 1, { stateReason: 'NOT_PLANNED' }),
    card('btg_back', 2, { stateReason: 'DUPLICATE' }),
  ];
  const plan = await planRelease(board(...cards), RELEASE, always);
  assert.deepEqual(ids(plan.archive), ['btg_back-1', 'btg_back-2']);
  assert.deepEqual(plan.release, []);
});

test('leaves open tickets and drafts where they are, with a warning', async () => {
  const open = card('btg_back', 1, { state: 'OPEN', stateReason: 'REOPENED' });
  const plan = await planRelease(board(open, draft), RELEASE, always);
  assert.deepEqual([plan.release, plan.archive, plan.waiting], [[], [], []]);
  assert.equal(plan.warnings.length, 2);
  assert.match(plan.warnings[0], /btg_back#1/);
  assert.match(plan.warnings[1], /An idea/);
});

test('leaves a ticket closed from an unknown repository, with a warning', async () => {
  const ticket = card('btg_back', 1, { pullRequests: [pullRequest('other')] });
  const plan = await planRelease(board(ticket), RELEASE, always);
  assert.deepEqual([plan.release, plan.waiting], [[], []]);
  assert.match(plan.warnings[0], /btg_back#1.*other/);
});

test('archives the previous release, but not the cards of this version', async () => {
  const previous = { column: CONFIG.previousColumn };
  const cards = [
    card('btg_back', 1, { ...previous, milestone: 'v1.0.1' }),
    card('btg_back', 2, { ...previous, milestone: null }),
    card('btg_back', 3, { ...previous, milestone: 'v1.1.0' }),
    { ...draft, ...previous },
  ];
  const plan = await planRelease(board(...cards), RELEASE, always);
  assert.deepEqual(ids(plan.archive), ['btg_back-1', 'btg_back-2', 'draft']);
});

test('archives the whole previous release when the version does not exist yet', async () => {
  const cards = [card('btg_back', 1, { column: CONFIG.previousColumn, milestone: null })];
  const plan = await planRelease(board(...cards), { ...RELEASE, version: null }, always);
  assert.deepEqual(ids(plan.archive), ['btg_back-1']);
});

test('ignores the other columns', async () => {
  const cards = ['Backlog', 'Ready', 'In progress', 'In review', null].map((column, i) =>
    card('btg_back', i, { column }),
  );
  const plan = await planRelease(board(...cards), RELEASE, always);
  assert.deepEqual(plan, { release: [], archive: [], waiting: [], warnings: [] });
});

// --- withTickets ---

test('adds the tickets to the release notes', () => {
  const notes = withTickets('Notes', [card('btg_back', 1).ticket, card('btg_front', 2).ticket]);
  assert.match(notes, /^Notes\n/);
  assert.match(notes, /\[btg_back#1\]\(https:\/\/github\.com\/Radjquit\/btg_back\/issues\/1\).*Ticket 1/);
  assert.match(notes, /btg_front#2/);
});

test('replaces the tickets instead of adding them twice', () => {
  const first = withTickets('Notes', [card('btg_back', 1).ticket]);
  assert.equal(withTickets(first, [card('btg_back', 1).ticket]), first);
  const second = withTickets(first, [card('btg_front', 2).ticket]);
  assert.doesNotMatch(second, /btg_back#1/);
  assert.match(second, /btg_front#2/);
});

test('keeps special characters of a title as they are', () => {
  const first = withTickets('Notes', [card('btg_back', 1).ticket]);
  const { ticket } = card('btg_back', 1, { title: "Cost in $& and $' [draft]" });
  assert.ok(withTickets(first, [ticket]).includes("Cost in $& and $' [draft]"));
});

test('says so when the release has no ticket', () => {
  assert.match(withTickets('Notes', []), /No ticket/);
});

// --- check ---

test('check changes nothing', async () => {
  const cards = [card('btg_back', 1), card('btg_back', 2, { column: CONFIG.previousColumn })];
  const { github, state } = fakeGitHub(cards);
  const plan = await check(github, COMMIT);
  assert.deepEqual(ids(plan.release), ['btg_back-1']);
  assert.deepEqual(ids(plan.archive), ['btg_back-2']);
  assert.deepEqual(state.calls, []);
});

test('check fails when the board cannot be read', async () => {
  const { github } = fakeGitHub([]);
  github.readBoard = async () => {
    throw new Error('No access to the board');
  };
  await assert.rejects(check(github, COMMIT), /No access to the board/);
});

// --- update ---

const CARDS = [
  card('btg_back', 1),
  card('btg_back', 2),
  card('btg_front', 3),
  card('btg_infra', 4, { column: CONFIG.previousColumn, milestone: 'v1.0.1' }),
  card('btg_infra', 5, { column: 'Backlog', state: 'OPEN', stateReason: null }),
];
const EXPECTED_CALLS = [
  'link btg_back v1.1.0 1,2',
  'link btg_front v1.1.0 3',
  'archive btg_infra-4',
  'move btg_back-1',
  'move btg_back-2',
  'move btg_front-3',
  'notes v1.1.0',
];

const assertReleased = (state) => {
  assert.deepEqual(state.archived, ['btg_infra-4']);
  const previous = state.cards.filter((c) => c.column === CONFIG.previousColumn);
  assert.deepEqual(ids(previous), ['btg_back-1', 'btg_back-2', 'btg_front-3']);
  assert.ok(previous.every((c) => c.ticket.milestone === 'v1.1.0'));
  for (const name of ['btg_back#1', 'btg_back#2', 'btg_front#3']) assert.ok(state.notes.includes(name));
  assert.ok(!state.notes.includes('btg_infra#4'));
};

test('update links, archives, moves, then completes the release notes', async () => {
  const { github, state } = fakeGitHub(CARDS);
  await update(github, COMMIT, 'v1.1.0');
  assert.deepEqual(state.calls, EXPECTED_CALLS);
  assertReleased(state);
});

test('update empties "Previous Release" when no ticket is released', async () => {
  const { github, state } = fakeGitHub([CARDS[3]]);
  await update(github, COMMIT, 'v1.1.0');
  assert.deepEqual(state.archived, ['btg_infra-4']);
  assert.match(state.notes, /No ticket/);
});

for (const failOn of EXPECTED_CALLS) {
  test(`update finishes the work when it runs again after failing on "${failOn}"`, async () => {
    const { github, state } = fakeGitHub(CARDS, { failOn });
    await assert.rejects(update(github, COMMIT, 'v1.1.0'), /Failed/);
    await update(github, COMMIT, 'v1.1.0');
    assertReleased(state);
  });
}

test('update refuses a version that is not the latest one', async () => {
  const { github, state } = fakeGitHub(CARDS, { latest: 'v1.2.0' });
  await assert.rejects(update(github, COMMIT, 'v1.1.0'), /v1\.2\.0/);
  assert.deepEqual(state.calls, []);
});

test('update refuses to run without a version', async () => {
  const { github, state } = fakeGitHub(CARDS);
  await assert.rejects(update(github, COMMIT, ''), /version/i);
  assert.deepEqual(state.calls, []);
});
