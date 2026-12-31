/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import page from '../index.html?raw';
import mainSource from '../src/main.ts?raw';

describe('page', () => {
  it('keeps the WebGL notice hidden until it is needed', () => {
    expect(page).toMatch(/<div id="notice"[^>]*\shidden>/);
  });

  it('has every element that main.ts looks up', () => {
    const ids = [...mainSource.matchAll(/querySelector<\w+>\('#([\w-]+)'\)/g)].map((m) => m[1]);
    expect(ids).toEqual(expect.arrayContaining(['scene', 'hud', 'notice']));
    for (const id of ids) {
      expect(page).toContain(`id="${id}"`);
    }
  });
});