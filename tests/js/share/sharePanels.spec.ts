import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AddCollaboratorForm from '../../../resources/js/Components/Share/AddCollaboratorForm.vue';
import ShareLinkPanel from '../../../resources/js/Components/Share/ShareLinkPanel.vue';
import TransferOwnershipPanel from '../../../resources/js/Components/Share/TransferOwnershipPanel.vue';
import type { ShareCollaborator } from '../../../resources/js/Components/Share/types';
import Combobox from '../../../resources/js/Components/UI/Combobox.vue';
import ConfirmDialog from '../../../resources/js/Components/UI/ConfirmDialog.vue';
import Select from '../../../resources/js/Components/UI/Select.vue';
import { useToast } from '../../../resources/js/Components/UI/useToast';

const get = vi.fn();

beforeEach(() => {
    get.mockReset();
    (window as unknown as { axios: unknown }).axios = { get };
    (globalThis as unknown as { route: unknown }).route = (
        name: string,
        param: string,
    ) => `/${name}/${param}`;
    useToast().toasts.splice(0);
});

const collaborator = (id: number, name: string): ShareCollaborator => ({
    id,
    user: { id, name, email: `${name}@example.test` },
    role: 'editor',
    invited_by: null,
    invited_at: null,
    accepted_at: null,
});

describe('ShareLinkPanel', () => {
    it('offers to generate a link when none exists, and says so', async () => {
        const wrapper = mount(ShareLinkPanel, {
            props: { shareLink: null, busy: false },
        });

        expect(wrapper.text()).toContain('No link has been generated');
        await wrapper.get('button').trigger('click');
        expect(wrapper.emitted('generate')).toHaveLength(1);
        expect(wrapper.find('input').exists()).toBe(false);
    });

    it('shows the link read-only and revokes it on request', async () => {
        const wrapper = mount(ShareLinkPanel, {
            props: { shareLink: 'https://x.test/s/abc', busy: false },
        });

        const input = wrapper.get('input');
        expect(input.element.value).toBe('https://x.test/s/abc');
        expect(input.attributes('readonly')).toBeDefined();

        const revoke = wrapper
            .findAll('button')
            .find((b) => b.text() === 'Revoke');
        await revoke!.trigger('click');
        expect(wrapper.emitted('revoke')).toHaveLength(1);
    });

    it('copies the link, toasts, and reverts the label', async () => {
        vi.useFakeTimers();
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });
        const wrapper = mount(ShareLinkPanel, {
            props: { shareLink: 'https://x.test/s/abc', busy: false },
        });

        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Copy')!
            .trigger('click');
        await flushPromises();

        expect(writeText).toHaveBeenCalledWith('https://x.test/s/abc');
        expect(wrapper.text()).toContain('Copied');
        expect(useToast().toasts.map((t) => t.text)).toContain('Link copied.');

        vi.advanceTimersByTime(2000);
        await flushPromises();
        expect(wrapper.text()).not.toContain('Copied');
        vi.useRealTimers();
    });

    it('disables every action while busy', () => {
        const wrapper = mount(ShareLinkPanel, {
            props: { shareLink: 'https://x.test/s/abc', busy: true },
        });
        for (const b of wrapper.findAll('button')) {
            expect(b.attributes('disabled')).toBeDefined();
        }
    });
});

describe('TransferOwnershipPanel', () => {
    it('tells the owner to add a collaborator first when there is none', () => {
        const wrapper = mount(TransferOwnershipPanel, {
            props: { collaborators: [], busy: false },
        });
        expect(wrapper.text()).toContain('Add a collaborator first');
        expect(wrapper.findComponent(Select).exists()).toBe(false);
    });

    it('lists only existing collaborators, with their roles', () => {
        const wrapper = mount(TransferOwnershipPanel, {
            props: {
                collaborators: [collaborator(5, 'Ana'), collaborator(6, 'Bo')],
                busy: false,
            },
        });
        expect(wrapper.findComponent(Select).props('options')).toEqual([
            { value: '5', label: 'Ana (editor)' },
            { value: '6', label: 'Bo (editor)' },
        ]);
    });

    it('confirms by name, then emits the chosen user and resets', async () => {
        const wrapper = mount(TransferOwnershipPanel, {
            props: {
                collaborators: [collaborator(5, 'Ana'), collaborator(6, 'Bo')],
                busy: false,
            },
        });
        const transfer = () => wrapper.get('button');
        expect(transfer().attributes('disabled')).toBeDefined();

        wrapper.findComponent(Select).vm.$emit('update:modelValue', '6');
        await wrapper.vm.$nextTick();
        expect(transfer().attributes('disabled')).toBeUndefined();

        await transfer().trigger('click');
        const dialog = wrapper.findComponent(ConfirmDialog);
        expect(dialog.props('show')).toBe(true);
        expect(dialog.props('message')).toContain('Bo will become the owner');

        dialog.vm.$emit('confirm');
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted('transfer')).toEqual([[6]]);
        expect(wrapper.findComponent(ConfirmDialog).props('show')).toBe(false);
        expect(transfer().attributes('disabled')).toBeDefined();
    });

    it('cancelling the dialog emits nothing', async () => {
        const wrapper = mount(TransferOwnershipPanel, {
            props: { collaborators: [collaborator(5, 'Ana')], busy: false },
        });
        wrapper.findComponent(Select).vm.$emit('update:modelValue', '5');
        await wrapper.vm.$nextTick();
        await wrapper.get('button').trigger('click');

        wrapper.findComponent(ConfirmDialog).vm.$emit('cancel');
        await wrapper.vm.$nextTick();

        expect(wrapper.emitted('transfer')).toBeUndefined();
        expect(wrapper.findComponent(ConfirmDialog).props('show')).toBe(false);
    });
});

describe('AddCollaboratorForm', () => {
    const mountForm = (busy = false) =>
        mount(AddCollaboratorForm, {
            props: { assessmentUuid: 'a1', busy },
        });

    it('does not search for fewer than two characters', async () => {
        const wrapper = mountForm();
        wrapper.findComponent(Combobox).vm.$emit('update:query', ' a');
        await flushPromises();
        expect(get).not.toHaveBeenCalled();
        expect(wrapper.findComponent(Combobox).props('options')).toEqual([]);
    });

    it('searches and offers name and email for each hit', async () => {
        get.mockResolvedValue({
            data: { users: [{ id: 9, name: 'Cy', email: 'cy@example.test' }] },
        });
        const wrapper = mountForm();
        wrapper.findComponent(Combobox).vm.$emit('update:query', 'cy');
        await flushPromises();

        expect(get).toHaveBeenCalledWith('/share.users.search/a1', {
            params: { query: 'cy' },
        });
        expect(wrapper.findComponent(Combobox).props('options')).toEqual([
            { value: '9', label: 'Cy', description: 'cy@example.test' },
        ]);
    });

    it('ignores a stale response that resolves after a newer search', async () => {
        let resolveFirst!: (v: unknown) => void;
        get.mockReturnValueOnce(
            new Promise((r) => {
                resolveFirst = r;
            }),
        ).mockResolvedValueOnce({
            data: { users: [{ id: 2, name: 'New', email: 'n@example.test' }] },
        });
        const wrapper = mountForm();
        const combo = wrapper.findComponent(Combobox);
        combo.vm.$emit('update:query', 'ol');
        combo.vm.$emit('update:query', 'new');
        await flushPromises();
        resolveFirst({
            data: { users: [{ id: 1, name: 'Old', email: 'o@example.test' }] },
        });
        await flushPromises();

        expect(
            wrapper
                .findComponent(Combobox)
                .props('options')
                .map((o: { label: string }) => o.label),
        ).toEqual(['New']);
    });

    it('adds nothing until someone is chosen, then emits id and role', async () => {
        get.mockResolvedValue({
            data: { users: [{ id: 9, name: 'Cy', email: 'cy@example.test' }] },
        });
        const wrapper = mountForm();
        await wrapper.get('form').trigger('submit');
        expect(wrapper.emitted('add')).toBeUndefined();
        expect(
            wrapper.get('button[type="submit"]').attributes('disabled'),
        ).toBeDefined();

        wrapper.findComponent(Combobox).vm.$emit('update:query', 'cy');
        await flushPromises();
        wrapper.findComponent(Combobox).vm.$emit('update:modelValue', '9');
        wrapper.findComponent(Select).vm.$emit('update:modelValue', 'manager');
        await flushPromises();
        await wrapper.get('form').trigger('submit');

        expect(wrapper.emitted('add')).toEqual([[9, 'manager']]);
        expect(wrapper.findComponent(Combobox).props('options')).toEqual([]);
    });
});
