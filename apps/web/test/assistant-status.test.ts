import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepStatusKey } from '../lib/assistantStatus.ts';

test('each tool maps to its friendly status', () => {
  assert.equal(stepStatusKey('list_models', true), 'assistant.step.models');
  assert.equal(stepStatusKey('build_tone', true), 'assistant.step.build');
  assert.equal(stepStatusKey('edit_preset', true), 'assistant.step.edit');
  assert.equal(stepStatusKey('get_preset', true), 'assistant.step.read');
  assert.equal(stepStatusKey('search_tone3000', true), 'assistant.step.search');
  assert.equal(stepStatusKey('upload_clone', true), 'assistant.step.upload');
  assert.equal(stepStatusKey('select_preset', true), 'assistant.step.loadPreset');
  assert.equal(stepStatusKey('list_presets', true), 'assistant.step.listPresets');
});

test('an unknown tool is generic, and a failed step says it is correcting', () => {
  assert.equal(stepStatusKey('whatever', true), 'assistant.step.other');
  assert.equal(stepStatusKey('build_tone', false), 'assistant.step.retry');
});
