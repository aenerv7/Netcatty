import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';

import { AppWordmark } from './AppWordmark';

for (const placement of ['sidebar', 'settings'] as const) {
  test(`AppWordmark displays upright PiTTY text in ${placement}`, () => {
    const markup = renderToStaticMarkup(<AppWordmark placement={placement} />);

    assert.match(markup, />PiTTY<\/span>$/);
    assert.match(markup, /\bnot-italic\b/);
    assert.equal(markup.includes('aria-hidden="true"'), placement === 'sidebar');
  });
}
