import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABOUT_PATH, aboutMetadata, SITE_DESCRIPTION, SITE_TITLE, softwareApplicationJsonLd } from '../lib/seo.ts';

test('title and description name both pedals and stay within search-snippet lengths', () => {
  assert.ok(SITE_TITLE.length <= 60, SITE_TITLE);
  assert.match(SITE_TITLE, /Pocket Master/);
  assert.match(SITE_TITLE, /Matribox II Pro/);
  assert.ok(SITE_DESCRIPTION.length <= 160, String(SITE_DESCRIPTION.length));
  assert.match(SITE_DESCRIPTION, /Pocket Master/);
  assert.match(SITE_DESCRIPTION, /Matribox II Pro/);
});

test('JSON-LD is a free MIT SoftwareApplication', () => {
  const ld = softwareApplicationJsonLd();
  assert.equal(ld['@type'], 'SoftwareApplication');
  assert.equal(ld.offers.price, '0');
  assert.equal(ld.operatingSystem, 'Web, macOS, Windows, Linux');
  assert.equal(ld.applicationCategory, 'MultimediaApplication');
  assert.match(ld.license, /MIT/);
});

test('the project page has its own search title and description within snippet lengths', () => {
  const { title, description } = aboutMetadata();
  assert.ok(title.length <= 70, title);
  assert.ok(description.length <= 200, String(description.length));
  assert.match(title, /OpenSonicX/);
  assert.equal(ABOUT_PATH, '/about');
});
