import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminScaleCard from '../../../resources/js/Components/Scales/AdminScaleCard.vue';
import type { ScaleSetDetail } from '../../../resources/js/Components/Scales/bands';
import ConfirmDialog from '../../../resources/js/Components/UI/ConfirmDialog.vue';

const put = vi.fn();
const del = vi.fn();

vi.mock('@inertiajs/vue3', async () => {
    const actual =
        await vi.importActual<typeof import('@inertiajs/vue3')>(
            '@inertiajs/vue3',
        );

    return {
        ...actual,
        router: {
            put: (...a: unknown[]) => put(...a),
            delete: (...a: unknown[]) => del(...a),
            on: () => () => {},
        },
    };
});

const band = {
    ordinal: 1,
    code: 'low',
    label: 'Low',
    lower_bound: 0,
    upper_bound: 10,
    representative: 5,
    suggested_representative: 5,
};

function setDetail(isBuiltin: boolean, name = 'Custom'): ScaleSetDetail {
    return {
        key: 'k1',
        name,
        is_builtin: isBuiltin,
        scales: {
            impact: {
                id: 1,
                kind: 'impact',
                name: 'Impact',
                unit: 'currency',
                is_system: false,
                bands: [band],
            },
            likelihood: null,
            strength: null,
        },
    };
}

function card(set: ScaleSetDetail, errors: Record<string, string> = {}) {
    return mount(AdminScaleCard, {
        props: { set, currency: 'EUR', topBandMultiplier: 3, errors },
        global: { stubs: { ScaleCards: true } },
    });
}

beforeEach(() => {
    put.mockReset();
    del.mockReset();
    (globalThis as unknown as { route: unknown }).route = (
        name: string,
        params: { scaleSet: string },
    ) => `/${name}/${params.scaleSet}`;
});

describe('AdminScaleCard', () => {
    it('lets a built-in scale be edited but not renamed or deleted', () => {
        const wrapper = card(setDetail(true, 'Standard'));

        expect(wrapper.text()).toContain('Built in');
        expect(wrapper.find('[data-testid="rename-k1"]').exists()).toBe(false);
        expect(wrapper.find('[data-testid="delete-k1"]').exists()).toBe(false);
        expect(wrapper.find('[data-testid="save-k1"]').text()).toBe(
            'Save Standard',
        );
    });

    it('saves the whole scale to its update route, keeping scroll', async () => {
        const wrapper = card(setDetail(false));

        await wrapper.get('[data-testid="save-k1"]').trigger('click');

        const [url, payload, options] = put.mock.calls[0];
        expect(url).toBe('/admin.scales.update/k1');
        expect(JSON.stringify(payload)).toContain('Low');
        expect(options.preserveScroll).toBe(true);
        options.onFinish();
    });

    it('renames through a toggled form, closing it on success', async () => {
        const wrapper = card(setDetail(false));
        expect(wrapper.find('form').exists()).toBe(false);

        await wrapper.get('[data-testid="rename-k1"]').trigger('click');
        await wrapper.get('input').setValue('Renamed');
        await wrapper.get('form').trigger('submit');

        const [url, body, options] = put.mock.calls[0];
        expect(url).toBe('/admin.scales.rename/k1');
        expect(body).toEqual({ name: 'Renamed' });

        options.onSuccess();
        await flushPromises();
        expect(wrapper.find('form').exists()).toBe(false);
    });

    it('shows a name error from either error key', async () => {
        const wrapper = card(setDetail(false), { name_k1: 'Taken.' });
        await wrapper.get('[data-testid="rename-k1"]').trigger('click');
        expect(wrapper.text()).toContain('Taken.');

        const generic = card(setDetail(false), { name: 'Required.' });
        await generic.get('[data-testid="rename-k1"]').trigger('click');
        expect(generic.text()).toContain('Required.');
    });

    it('shows band errors for this scale only', () => {
        const wrapper = card(setDetail(false), { bands_k1: 'Bands overlap.' });
        expect(wrapper.get('[data-testid="band-errors"]').text()).toBe(
            'Bands overlap.',
        );
        expect(
            card(setDetail(false), { bands_other: 'x' })
                .find('[data-testid="band-errors"]')
                .exists(),
        ).toBe(false);
    });

    it('deletes only after the confirmation', async () => {
        const wrapper = card(setDetail(false));

        await wrapper.get('[data-testid="delete-k1"]').trigger('click');
        const dialog = wrapper.findComponent(ConfirmDialog);
        expect(dialog.props('show')).toBe(true);
        expect(del).not.toHaveBeenCalled();

        dialog.vm.$emit('cancel');
        await wrapper.vm.$nextTick();
        expect(wrapper.findComponent(ConfirmDialog).props('show')).toBe(false);
        expect(del).not.toHaveBeenCalled();

        await wrapper.get('[data-testid="delete-k1"]').trigger('click');
        wrapper.findComponent(ConfirmDialog).vm.$emit('confirm');
        await wrapper.vm.$nextTick();

        expect(del).toHaveBeenCalledWith('/admin.scales.destroy/k1', {
            preserveScroll: true,
        });
        expect(wrapper.findComponent(ConfirmDialog).props('show')).toBe(false);
    });

    it('resets the draft and name when the set prop changes', async () => {
        const wrapper = card(setDetail(false, 'Before'));
        await wrapper.get('[data-testid="rename-k1"]').trigger('click');

        await wrapper.setProps({ set: setDetail(false, 'After') });

        expect((wrapper.get('input').element as HTMLInputElement).value).toBe(
            'After',
        );
        expect(wrapper.text()).not.toContain('Not saved yet.');
    });
});
