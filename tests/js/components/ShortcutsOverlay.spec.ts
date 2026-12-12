import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import ShortcutsOverlay from '../../../resources/js/Components/Shortcuts/ShortcutsOverlay.vue';

let wrapper: ReturnType<typeof mount> | null = null;

afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    document.body.innerHTML = '';
});

function press(init: KeyboardEventInit, target: EventTarget = document) {
    const event = new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        ...init,
    });
    target.dispatchEvent(event);
    return event;
}

const shown = () => (wrapper!.vm as unknown as { show: boolean }).show;

describe('ShortcutsOverlay', () => {
    it('opens on ?, and swallows the key', () => {
        wrapper = mount(ShortcutsOverlay, { attachTo: document.body });
        expect(shown()).toBe(false);

        const event = press({ key: '?' });

        expect(shown()).toBe(true);
        expect(event.defaultPrevented).toBe(true);
    });

    it('ignores ? while typing in a field or editable element', () => {
        wrapper = mount(ShortcutsOverlay, { attachTo: document.body });
        const input = document.createElement('input');
        const area = document.createElement('textarea');
        const editable = document.createElement('div');
        Object.defineProperty(editable, 'isContentEditable', { value: true });
        document.body.append(input, area, editable);

        for (const target of [input, area, editable]) {
            press({ key: '?' }, target);
            expect(shown()).toBe(false);
        }
    });

    it('ignores ? with Ctrl or Meta held, and other keys', () => {
        wrapper = mount(ShortcutsOverlay, { attachTo: document.body });
        press({ key: '?', ctrlKey: true });
        press({ key: '?', metaKey: true });
        press({ key: 'a' });
        expect(shown()).toBe(false);
    });

    it('stops listening once unmounted', () => {
        wrapper = mount(ShortcutsOverlay, { attachTo: document.body });
        const vm = wrapper.vm as unknown as { show: boolean };
        wrapper.unmount();
        wrapper = null;
        press({ key: '?' });
        expect(vm.show).toBe(false);
    });

    it('documents the shortcuts once open', async () => {
        wrapper = mount(ShortcutsOverlay, { attachTo: document.body });
        press({ key: '?' });
        await wrapper.vm.$nextTick();
        expect(document.body.textContent).toContain('Keyboard shortcuts');
        expect(document.body.textContent).toContain('Add sibling below');
    });
});
