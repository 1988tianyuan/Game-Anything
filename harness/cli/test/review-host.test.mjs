import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { beforeEach } from 'node:test';
import { openPolicy } from '../lib/arena.mjs';
import { askImages, describeImageHost, IMAGE_HOSTS } from '../lib/review-host.mjs';

const schema = { type: 'object', required: ['about', 'count'], properties: { about: { type: 'string' }, count: { type: 'integer' } } };
const images = [{ name: 'opening.png', bytes: Buffer.from('a') }, { name: 'after action.png', bytes: Buffer.from('bb') }];

function withEnv(t, key, value) {
  const before = process.env[key];
  if (value === undefined) delete process.env[key]; else process.env[key] = value;
  t.after(() => { if (before === undefined) delete process.env[key]; else process.env[key] = before; });
}

beforeEach((t) => withEnv(t, 'GA_HOST_ADAPTER', undefined));

test('any agent CLI can answer through GA_REVIEW_COMMAND with the same folder contract', async (t) => {
  // The command sees prompt.md, schema.json and images/ and writes response.json.
  withEnv(t, 'GA_REVIEW_COMMAND', `node -e "const fs=require('fs');const d=process.env.GA_REVIEW_DIR;const imgs=fs.readdirSync(d+'/images');const p=fs.readFileSync(process.env.GA_REVIEW_PROMPT,'utf8');fs.writeFileSync(process.env.GA_REVIEW_OUT,JSON.stringify({about:p.includes('Which game')?'ok':'no',count:imgs.length,model:process.env.GA_REVIEW_MODEL}))"`);
  const { answer, model } = await askImages({ host: 'command', model: 'local-vision', images, prompt: 'Which game is this?', schema });
  assert.deepEqual([answer.about, answer.count, answer.model, model], ['ok', 2, 'local-vision', 'local-vision']);
});

test('a host answer missing a required field is rejected, not guessed', async (t) => {
  withEnv(t, 'GA_REVIEW_COMMAND', `node -e "require('fs').writeFileSync(process.env.GA_REVIEW_OUT,JSON.stringify({about:'x'}))"`);
  await assert.rejects(askImages({ host: 'command', images, prompt: 'q', schema }), /missing "count"/);
});

test('a failing command and an unconfigured or unknown host are reported plainly', async (t) => {
  withEnv(t, 'GA_REVIEW_COMMAND', 'exit 3');
  await assert.rejects(askImages({ host: 'command', images, prompt: 'q', schema }), /GA_REVIEW_COMMAND failed/);
  delete process.env.GA_REVIEW_COMMAND;
  assert.deepEqual(describeImageHost('command'), { ok: false, why: 'set GA_HOST_ADAPTER or GA_REVIEW_COMMAND' });
  assert.match(describeImageHost('nanobot').why, /unknown review host/);
  assert.deepEqual(IMAGE_HOSTS, ['codex', 'claude', 'gemini', 'agy', 'command']);
});

test('one command adapter serves an arena policy and an isolated image review', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ga-review-adapter-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const config = path.join(root, 'host.json');
  const script = path.join(root, 'host.mjs');
  const reviewPath = path.join(root, 'review-path.txt');
  await writeFile(config, JSON.stringify({
    version: 1,
    command: [process.execPath, script],
    inherit: ['GA_TEST_REVIEW_PATH'],
  }));
  await writeFile(script, `
    import assert from 'node:assert/strict';
    import { readFileSync, writeFileSync } from 'node:fs';
    const input = readFileSync(0, 'utf8');
    const reply = (value) => console.log(JSON.stringify(value));
    switch (process.env.GA_HOST_OPERATION) {
      case 'policy':
        assert.ok(input.includes('"legal":[{"id":"depart"}]'));
        reply('depart');
        break;
      case 'review':
        assert.equal(readFileSync('images/01-opening.png', 'utf8'), 'fixture image');
        assert.ok(input.includes('schema.json'));
        writeFileSync(process.env.GA_TEST_REVIEW_PATH, process.cwd());
        reply({ legible: true });
        break;
      default:
        throw new Error('Unexpected adapter operation');
    }
  `);
  process.env.GA_HOST_ADAPTER = config;
  withEnv(t, 'GA_TEST_REVIEW_PATH', reviewPath);

  const policy = await openPolicy('command', { dir: root, env: { manifest: {} }, modelTimeout: 5000 });
  assert.equal(await policy.act({ observation: {}, legal: [{ id: 'depart' }] }), 'depart');
  const review = {
    host: 'command', prompt: 'Inspect the opening.', timeout: 5000,
    images: [{ name: 'opening.png', bytes: Buffer.from('fixture image') }],
    schema: { required: ['legible'] },
  };
  assert.deepEqual((await askImages(review)).answer, { legible: true });
  const reviewDir = await readFile(reviewPath, 'utf8');
  await assert.rejects(readFile(path.join(reviewDir, 'prompt.md')), { code: 'ENOENT' });
  await writeFile(config, JSON.stringify({ version: 1, command: 'invalid string' }));
  await assert.rejects(askImages(review), /command argv array/);
});

// A stub `gemini` on PATH: it checks the headless flags, that every `@image` it is given exists,
// and prints the CLI's `-o json` envelope. CI never calls the real CLI.
async function stubGemini(t, reply) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga gemini stub '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const log = path.join(dir, 'calls.jsonl');
  const sh = (value) => `'${value.replaceAll("'", `'\\''`)}'`;
  await writeFile(path.join(dir, 'gemini'), `#!/bin/sh\nexec ${sh(process.execPath)} ${sh(path.join(dir, 'stub.mjs'))} "$@"\n`, { mode: 0o755 });
  await writeFile(path.join(dir, 'stub.mjs'), `
    import { appendFileSync, existsSync, readFileSync } from 'node:fs';
    const input = readFileSync(0, 'utf8');
    const refs = [...input.matchAll(/@(\\S+)/g)].map((match) => match[1]);
    appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), input, refs,
      present: refs.every((ref) => existsSync(ref)), leak: process.env.GA_TEST_UNRELATED_HOST_ENV ?? null }) + '\\n');
    process.stdout.write(JSON.stringify(${JSON.stringify(reply)}));
  `);
  withEnv(t, 'PATH', dir + path.delimiter + process.env.PATH);
  withEnv(t, 'GA_TEST_UNRELATED_HOST_ENV', 'not-for-gemini');
  return async () => (await readFile(log, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
}

test('gemini judges images inlined by @path in headless plan mode and reports the model that answered', async (t) => {
  const calls = await stubGemini(t, { session_id: 's', response: '```json\n{"about":"ok","count":2}\n```',
    stats: { models: { 'gemini-pro-test': {}, 'gemini-flash-lite-router': {} } } });
  const { answer, model } = await askImages({ host: 'gemini', model: 'gemini-pro-test', images, prompt: 'Which game is this?', schema });
  assert.deepEqual([answer, model], [{ about: 'ok', count: 2 }, 'gemini-pro-test']);
  const [call] = await calls();
  assert.deepEqual(call.args, ['-p', '', '-o', 'json', '--approval-mode', 'plan', '--skip-trust', '-m', 'gemini-pro-test']);
  assert.deepEqual(call.refs, ['images/01-opening.png', 'images/02-after-action.png']);
  assert.equal(call.present, true);
  assert.ok(call.input.startsWith('Which game is this?'));
  assert.equal(call.leak, null);
});

test('a gemini error envelope or a model that did not answer is not accepted as a verdict', async (t) => {
  await stubGemini(t, { error: { type: 'AuthError', message: 'sign in' } });
  await assert.rejects(askImages({ host: 'gemini', images, prompt: 'q', schema }), /no structured answer \(gemini returned no answer: sign in\)/);
});

test('gemini plays an arena turn as a model host', async (t) => {
  const calls = await stubGemini(t, { response: '"depart"', stats: { models: { 'gemini-test': {} } } });
  const policy = await openPolicy('gemini', { env: { manifest: {} } });
  assert.equal(await policy.act({ legal: [{ id: 'depart' }] }), 'depart');
  const [call] = await calls();
  assert.deepEqual(call.args, ['-p', '', '-o', 'json', '--approval-mode', 'plan', '--skip-trust']);
  assert.match(call.input, /"legal":\[\{"id":"depart"\}\]/);
});

// A stub `agy` on PATH: it records argv, the folder it ran in and what it could see there, then prints `reply`.
async function stubAgy(t, reply) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga agy stub '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const log = path.join(dir, 'calls.jsonl');
  const sh = (value) => `'${value.replaceAll("'", `'\\''`)}'`;
  await writeFile(path.join(dir, 'agy'), `#!/bin/sh\nexec ${sh(process.execPath)} ${sh(path.join(dir, 'stub.mjs'))} "$@"\n`, { mode: 0o755 });
  await writeFile(path.join(dir, 'stub.mjs'), `
    import { appendFileSync, existsSync, readdirSync } from 'node:fs';
    appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(),
      entries: readdirSync('.').sort(), images: existsSync('images') ? readdirSync('images').sort() : [],
      leak: process.env.GA_TEST_UNRELATED_HOST_ENV ?? null }) + '\\n');
    process.stdout.write(JSON.stringify(${JSON.stringify(reply)}));
  `);
  withEnv(t, 'PATH', dir + path.delimiter + process.env.PATH);
  withEnv(t, 'GA_TEST_UNRELATED_HOST_ENV', 'not-for-agy');
  return async () => (await readFile(log, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
}

test('agy judges images read-only in plan mode with the schema enforced and returns the requested model', async (t) => {
  const calls = await stubAgy(t, { status: 'SUCCESS', response: '', structured_output: { about: 'ok', count: 2 } });
  const { answer, model } = await askImages({ host: 'agy', model: 'gemini-test-high', images, prompt: 'Which game is this?', schema });
  assert.deepEqual([answer, model], [{ about: 'ok', count: 2 }, 'gemini-test-high']);
  const [call] = await calls();
  assert.equal(call.args[0], '-p');
  assert.match(call.args[1], /^Which game is this\?[\s\S]*images\/01-opening\.png[\s\S]*Do not run commands or scripts\.\n$/);
  assert.deepEqual(call.args.slice(2), ['--output-format', 'json', '--mode', 'plan', '--disable-slash-commands',
    '--json-schema', 'schema.json', '--model', 'gemini-test-high']);
  assert.deepEqual([call.entries, call.images, call.leak], [['images', 'prompt.md', 'schema.json'], ['01-opening.png', '02-after-action.png'], null]);
});

test('an agy run that ends unsuccessfully or with a denied tool and no reply is not a verdict', async (t) => {
  await stubAgy(t, { status: 'ERROR', error: { message: 'authentication required' } });
  await assert.rejects(askImages({ host: 'agy', images, prompt: 'q', schema }), /agy run ended ERROR: authentication required/);
});

test('an agy reply with a denied tool and no text is rejected', async (t) => {
  await stubAgy(t, { status: 'SUCCESS', response: '', denied_actions: [{ action: 'command' }] });
  await assert.rejects(askImages({ host: 'agy', images, prompt: 'q', schema }), /agy returned an empty reply/);
});

test('agy plays an arena turn from an empty folder, never the project it was started in', async (t) => {
  const calls = await stubAgy(t, { status: 'SUCCESS', response: '```json\n"depart"\n```' });
  const policy = await openPolicy('agy', { env: { manifest: {} } });
  assert.equal(await policy.act({ legal: [{ id: 'depart' }] }), 'depart');
  const [call] = await calls();
  assert.match(call.args[1], /"legal":\[\{"id":"depart"\}\][\s\S]*do not use tools\.$/);
  assert.deepEqual(call.args.slice(2), ['--output-format', 'json', '--mode', 'plan', '--disable-slash-commands']);
  assert.deepEqual(call.entries, []);
  assert.notEqual(call.cwd, process.cwd());
});
