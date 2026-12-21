import { describe, it, expect, vi, beforeEach } from 'vitest';

// ------------------------------------------------------------- the fakes

let verdict: Record<string, string> = {};
const rows: any[] = [];
const disk = new Map<string, Buffer>();

vi.mock('@google-cloud/vision', () => ({
    ImageAnnotatorClient: class {
        async safeSearchDetection() { return [{ safeSearchAnnotation: verdict }]; }
    },
}));

// no antivirus daemon here: the pipeline carries on without it, as in development
vi.mock('clamscan', () => ({ default: class { async init() { throw new Error('no clamd in tests'); } } }));

vi.mock('../src/db/index.js', () => ({
    prisma: {
        fileUpload: {
            findUnique: async ({ where }: any) => {
                const row = rows.find((r) => r.sha256Hash === where.sha256Hash);
                return row ? { ...row } : null;
            },
            upsert: async ({ where, update, create }: any) => {
                const row = rows.find((r) => r.sha256Hash === where.sha256Hash);
                if (row) return { ...Object.assign(row, update) };
                rows.push({ ...create });
                return { ...create };
            },
        },
    },
}));

vi.mock('fs', async (original) => {
    const actual = await original<typeof import('fs')>();
    const fake = {
        ...actual,
        existsSync: () => true,
        writeFileSync: (file: string, data: Buffer) => { disk.set(file, data); },
        rmSync: (file: string) => { disk.delete(file); },
    };
    return { ...fake, default: fake };
});

const { mustBan, storeImageBuffer } = await import('../src/routes/image.js');

// ------------------------------------------------------------- helpers

const PNG = Buffer.alloc(64);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(PNG);

const folderOf = (kind: 'public' | 'banned') =>
    [...disk.keys()].filter((file) => file.includes(kind === 'banned' ? '/banned-images/' : '/user-uploaded-images/'));

const CLEAN = { adult: 'VERY_UNLIKELY', violence: 'VERY_UNLIKELY', racy: 'VERY_UNLIKELY' };

beforeEach(() => {
    rows.length = 0;
    disk.clear();
    verdict = CLEAN;
});

// ------------------------------------------------------------- the rule

describe('mustBan', () => {
    it('lets through the comic page SafeSearch calls racy LIKELY', () => {
        // the real verdict for page 1 of a contest entry: a dressed cartoon character in a neon city
        expect(mustBan({ adult: 'UNLIKELY', spoof: 'VERY_LIKELY', medical: 'UNLIKELY', violence: 'UNLIKELY', racy: 'LIKELY' })).toBe(false);
        expect(mustBan({ ...CLEAN, racy: 'POSSIBLE' })).toBe(false);
    });

    it('still refuses racy at VERY_LIKELY', () => {
        expect(mustBan({ ...CLEAN, racy: 'VERY_LIKELY' })).toBe(true);
    });

    it('refuses adult and violence from LIKELY up', () => {
        expect(mustBan({ ...CLEAN, adult: 'LIKELY' })).toBe(true);
        expect(mustBan({ ...CLEAN, adult: 'VERY_LIKELY' })).toBe(true);
        expect(mustBan({ ...CLEAN, violence: 'LIKELY' })).toBe(true);
        expect(mustBan({ ...CLEAN, violence: 'VERY_LIKELY' })).toBe(true);
        expect(mustBan({ ...CLEAN, adult: 'POSSIBLE', violence: 'POSSIBLE' })).toBe(false);
    });

    it('does not refuse an image with no verdict', () => {
        expect(mustBan(undefined)).toBe(false);
        expect(mustBan(null)).toBe(false);
    });
});

// ------------------------------------------------------------- the pipeline

describe('storeImageBuffer', () => {
    it('stores a clean image in the served folder', async () => {
        const stored = await storeImageBuffer(PNG, PNG.length, 7);

        expect(stored.banned).toBe(false);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ userId: 7, banned: false, fileName: stored.fileName });
        expect(folderOf('public')).toHaveLength(1);
        expect(folderOf('banned')).toHaveLength(0);
    });

    it('keeps a refused image out of the served folder', async () => {
        verdict = { ...CLEAN, adult: 'VERY_LIKELY' };
        const stored = await storeImageBuffer(PNG, PNG.length, 7);

        expect(stored.banned).toBe(true);
        expect(rows[0].banned).toBe(true);
        expect(folderOf('public')).toHaveLength(0);
        expect(folderOf('banned')).toHaveLength(1);
    });

    it('accepts the same image a second time instead of failing on the unique hash', async () => {
        const first = await storeImageBuffer(PNG, PNG.length, 7);
        const second = await storeImageBuffer(PNG, PNG.length, 7);

        expect(second).toEqual(first);
        expect(rows).toHaveLength(1);
    });

    it('releases an image refused earlier once the scan lets it through', async () => {
        verdict = { ...CLEAN, adult: 'VERY_LIKELY' };
        await storeImageBuffer(PNG, PNG.length, 7);

        verdict = CLEAN;
        const again = await storeImageBuffer(PNG, PNG.length, 7);

        expect(again.banned).toBe(false);
        expect(rows).toHaveLength(1);
        expect(rows[0].banned).toBe(false);
        expect(folderOf('public')).toHaveLength(1);
        expect(folderOf('banned')).toHaveLength(0);
    });

    it('pulls an image out of the served folder if it is refused on a later upload', async () => {
        await storeImageBuffer(PNG, PNG.length, 7);

        verdict = { ...CLEAN, violence: 'LIKELY' };
        const again = await storeImageBuffer(PNG, PNG.length, 7);

        expect(again.banned).toBe(true);
        expect(rows[0].banned).toBe(true);
        expect(folderOf('public')).toHaveLength(0);
        expect(folderOf('banned')).toHaveLength(1);
    });

    it('leaves the row with whoever uploaded the image first', async () => {
        await storeImageBuffer(PNG, PNG.length, 7);
        await storeImageBuffer(PNG, PNG.length, 8);

        expect(rows).toHaveLength(1);
        expect(rows[0].userId).toBe(7);
    });
});
