// The push Lambda's ship list comes from its requires (scripts/lambdaBundle.mjs),
// so a new helper can't be left behind by deploy-push-lambda.sh.
import { describe, it, expect } from 'vitest';
import { localRequires, bundleFiles } from '../../scripts/lambdaBundle.mjs';

describe('localRequires', () => {
  it('finds relative requires and skips packages and built-ins', () => {
    const source = `
      const crypto = require('crypto');
      const webpush = require("web-push");
      const { a } = require('./a.js');
      const b = require( './b' );
      const again = require('./a.js');
      const up = require('../shared/c.js');
    `;
    expect(localRequires(source)).toEqual(['./a.js', './b.js', '../shared/c.js']);
  });
});

describe('bundleFiles', () => {
  it('follows requires through helpers, once each, entry first', () => {
    const files = {
      'lambda/index.js': "require('./x.js'); require('./y.js')",
      'lambda/x.js': "require('./y.js'); require('./z')",
      'lambda/y.js': "require('./x.js')",
      'lambda/z.js': ''
    };
    expect(bundleFiles('lambda/index.js', (path) => files[path]))
      .toEqual(['lambda/index.js', 'lambda/x.js', 'lambda/y.js', 'lambda/z.js']);
  });

  it('the real push Lambda resolves to files that exist, with its known helpers', () => {
    const list = bundleFiles();
    expect(list[0]).toBe('aws-lambda/push-notify.js');
    for (const helper of ['dbRetry.js', 'pushFit.js', 'apnsSend.js', 'sentryLambda.js']) {
      expect(list).toContain(`aws-lambda/${helper}`);
    }
  });
});
