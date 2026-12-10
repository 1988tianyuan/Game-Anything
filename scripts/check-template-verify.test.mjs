import assert from 'node:assert/strict';
import test from 'node:test';
import { problem } from './check-template-verify.mjs';

test('only checks that need a person may stay open', () => {
  assert.equal(problem('launch', { status: 'PASS' }), null);
  assert.equal(problem('blind', { status: 'NOT_RUN', summary: 'Missing qa/playtest-v2.json.' }), null);
  assert.equal(problem('firstlook', { status: 'NOT_RUN', summary: 'Ask an independent newcomer' }), null);
  assert.equal(problem('mastery', { status: 'NOT_RUN', summary: "64 held-out seeds; run ga trust '/x' after reviewing" }), null);
  assert.equal(problem('spec', { status: 'FAIL',
    summary: '2 built, 0 missing, 0 broken, 2 not assessed of 4; R2 not assessed (no reviewer verdict)' }), null);
});

test('everything else an untouched template shows is a defect', () => {
  assert.ok(problem('firstlook', { status: 'FAIL', summary: 'ga.json firstlook.en.about needs an intent sentence' }));
  assert.ok(problem('mastery', { status: 'NOT_RUN', summary: 'no policies declared' }));
  assert.ok(problem('blind', { status: 'FAIL', summary: 'newcomer stalled' }));
  assert.ok(problem('ux', { status: 'NOT_RUN', summary: 'U3 no [data-ga-preview]' }));
  assert.ok(problem('spec', { status: 'FAIL', summary: '1 built, 1 missing, 0 broken; R2 not assessed (no reviewer verdict)' }));
  assert.ok(problem('spec', { status: 'FAIL', summary: '1 built, 0 missing, 0 broken; R1 broken in browser' }));
  assert.ok(problem('i18n', { status: 'FAIL', summary: 'text covered' }));
});
