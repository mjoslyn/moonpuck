import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { CANVAS_CSS } from '../src/lib/puck/canvas-css';

// Puck gives every drop zone height: 100% (its DropZone styles). Where the content area has a set height
// (the Event details block's grid cell), a block holding blocks took the whole of it and pushed the blocks
// after it over the footer.
describe('editor canvas styles', () => {
  it('lets a block holding blocks keep its own height inside another drop zone', () => {
    const window = new Window();
    const document = window.document;
    document.head.innerHTML = `<style>.zone{position:relative;height:100%}</style><style>${CANVAS_CSS}</style>`;
    document.body.innerHTML =
      '<div class="zone root" data-puck-dropzone="root:default-zone"><div class="zone c-columns" data-puck-dropzone="columns-1:children"></div></div>';
    const root = document.querySelector('.root')!;
    const nested = document.querySelector('.c-columns')!;
    expect(window.getComputedStyle(nested).height).toBe('auto');
    expect(window.getComputedStyle(root).height).toBe('100%');
  });
});
