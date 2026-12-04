// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import AddMovie from '../components/AddMovie.vue';
import DrawMovie from '../components/DrawMovie.vue';

// Report of 2026-12-04: the add box sat right on top of Draw a movie, with
// return as the only way to add, so the thumb went for Draw mid-typing.

function makeStore () {
  return createStore({
    state: { addBoxHasText: false, movieHat: [{ title: 'Dune' }] },
    getters: { hatIsFresh: () => true },
    mutations: {
      setAddBoxHasText (state, value) { state.addBoxHasText = Boolean(value); }
    }
  });
}

describe('the add box and Draw a movie', () => {
  it('shows Add only once there is text, and quiets Draw meanwhile', async () => {
    const store = makeStore();
    const add = mount(AddMovie, { global: { plugins: [store] } });
    const draw = mount(DrawMovie, { global: { plugins: [store] } });

    expect(add.find('.add-movie__go').exists()).toBe(false);
    expect(draw.find('button').attributes('disabled')).toBeUndefined();

    await add.find('input').setValue('Dune');
    await draw.vm.$nextTick();
    expect(add.find('.add-movie__go').text()).toBe('Add');
    expect(draw.find('button').classes()).toContain('draw-movie__quiet');
    expect(draw.find('button').attributes('disabled')).toBeDefined();

    await add.find('input').setValue('   ');
    await draw.vm.$nextTick();
    expect(add.find('.add-movie__go').exists()).toBe(false);
    expect(draw.find('button').classes()).not.toContain('draw-movie__quiet');
  });

  it('hands Draw back when the box goes away', async () => {
    const store = makeStore();
    const add = mount(AddMovie, { global: { plugins: [store] } });
    await add.find('input').setValue('Dune');
    expect(store.state.addBoxHasText).toBe(true);
    add.unmount();
    expect(store.state.addBoxHasText).toBe(false);
  });
});
