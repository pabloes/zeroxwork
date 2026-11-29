/**
 * What the bot does to one member, with Discord and the database stood in for.
 *
 * The case this file exists for: the owner gives the member role by hand to
 * somebody who has not linked. The periodic pass used to take it away again.
 */
import { describe, it, expect } from 'vitest';
import { syncMember } from '../src/sync.js';

const MEMBER = 'role-member';
const CREATOR = 'role-creator';
const MODERATOR = 'role-moderator'; // not ours: the bot must never touch it

const config: any = { roleIds: new Map([['zeroxwork', MEMBER], ['crash_city_creator', CREATOR]]) };
const managed = new Set([MEMBER, CREATOR]);

function fakeMember(id: string, roles: string[]) {
    const held = new Set(roles);
    return {
        id,
        held,
        roles: {
            cache: { keys: () => held.keys() },
            add: async (ids: string[]) => { ids.forEach((role) => held.add(role)); },
            remove: async (ids: string[]) => { ids.forEach((role) => held.delete(role)); },
        },
    } as any;
}

/** links: discordId -> the role keys granted by hand in the admin panel */
function fakePrisma(links: Record<string, string[]>) {
    const touched: string[] = [];
    return {
        touched,
        discordLink: {
            findUnique: async ({ where }: any) => (where.discordId in links
                ? { id: 1, discordId: where.discordId, user: { discordRoles: links[where.discordId].map((roleKey) => ({ roleKey })) } }
                : null),
            update: async () => { touched.push('synced'); return {}; },
        },
    } as any;
}

describe('a role given by hand', () => {
    it('stays when the bot comes round on its own', async () => {
        const member = fakeMember('jeyjey', [MEMBER, MODERATOR]);
        const outcome = await syncMember(member, fakePrisma({}), config, managed);
        expect([...member.held].sort()).toEqual([MEMBER, MODERATOR].sort());
        expect(outcome.applied).toEqual({ add: [], remove: [] });
    });

    it('stays for a linked member holding a role no grant covers', async () => {
        const member = fakeMember('ana', [MEMBER, CREATOR]);
        await syncMember(member, fakePrisma({ ana: [] }), config, managed);
        expect(member.held.has(CREATOR)).toBe(true);
    });
});

describe('what the website asks for', () => {
    it('is given: a linked member without the role gets it, on any pass', async () => {
        const member = fakeMember('ana', []);
        const outcome = await syncMember(member, fakePrisma({ ana: [] }), config, managed);
        expect([...member.held]).toEqual([MEMBER]);
        expect(outcome.applied.add).toEqual([MEMBER]);
    });

    it('is taken away when the website queued an unlink for that account', async () => {
        const member = fakeMember('ana', [MEMBER, MODERATOR]);
        const outcome = await syncMember(member, fakePrisma({}), config, managed, true);
        expect([...member.held]).toEqual([MODERATOR]);
        expect(outcome.applied.remove).toEqual([MEMBER]);
    });

    it('takes away only the role a deleted grant covered, when a grant changes', async () => {
        const member = fakeMember('ana', [MEMBER, CREATOR]);
        await syncMember(member, fakePrisma({ ana: [] }), config, managed, true);
        expect([...member.held]).toEqual([MEMBER]);
    });

    it('never touches a role the bot does not manage, even when allowed to remove', async () => {
        const member = fakeMember('ana', [MODERATOR]);
        await syncMember(member, fakePrisma({}), config, managed, true);
        expect(member.held.has(MODERATOR)).toBe(true);
    });

    it('does not take the role from somebody whose unlink was queued by mistake: the link is still there', async () => {
        const member = fakeMember('ana', [MEMBER]);
        await syncMember(member, fakePrisma({ ana: [] }), config, managed, true);
        expect(member.held.has(MEMBER)).toBe(true);
    });
});

/**
 * ZEROxCREATOR is not granted, it is read off the portfolio on every pass. So
 * what matters here is that the bot asks, that it only asks when the role is
 * configured, and that losing the last published item does not cost the role
 * on a pass nobody queued -- same rule as every other role.
 */
const ZEROXCREATOR = 'role-zeroxcreator';

const withCreator: any = {
    roleIds: new Map([['zeroxwork', MEMBER], ['crash_city_creator', CREATOR], ['zeroxcreator', ZEROXCREATOR]]),
};
const managedWithCreator = new Set([MEMBER, CREATOR, ZEROXCREATOR]);

/** links: discordId -> account id. `creators`: the accounts with a live item. */
function fakePortfolio(links: Record<string, number>, creators: number[]) {
    const asked: number[] = [];
    return {
        asked,
        discordLink: {
            findUnique: async ({ where }: any) => (where.discordId in links
                ? {
                    id: 1,
                    discordId: where.discordId,
                    userId: links[where.discordId],
                    user: { discordRoles: [] },
                }
                : null),
            update: async () => ({}),
        },
        project: {
            findFirst: async ({ where }: any) => {
                const userId = where.OR[0].createdById;
                asked.push(userId);
                return creators.includes(userId) ? { id: 7 } : null;
            },
        },
    } as any;
}

describe('the creator role', () => {
    it('goes to a linked account with a published portfolio item', async () => {
        const member = fakeMember('ana', []);
        const outcome = await syncMember(member, fakePortfolio({ ana: 5 }, [5]), withCreator, managedWithCreator);
        expect([...member.held].sort()).toEqual([MEMBER, ZEROXCREATOR].sort());
        expect(outcome.applied.add.sort()).toEqual([MEMBER, ZEROXCREATOR].sort());
    });

    it('is withheld from a linked account with nothing published', async () => {
        const member = fakeMember('ana', []);
        await syncMember(member, fakePortfolio({ ana: 5 }, []), withCreator, managedWithCreator);
        expect([...member.held]).toEqual([MEMBER]);
    });

    it('comes off when the website queued the change and the last item is gone', async () => {
        const member = fakeMember('ana', [MEMBER, ZEROXCREATOR]);
        const outcome = await syncMember(member, fakePortfolio({ ana: 5 }, []), withCreator, managedWithCreator, true);
        expect([...member.held]).toEqual([MEMBER]);
        expect(outcome.applied.remove).toEqual([ZEROXCREATOR]);
    });

    it('stays on a pass nobody queued, like every other role', async () => {
        const member = fakeMember('ana', [MEMBER, ZEROXCREATOR]);
        await syncMember(member, fakePortfolio({ ana: 5 }, []), withCreator, managedWithCreator);
        expect(member.held.has(ZEROXCREATOR)).toBe(true);
    });

    it('asks the portfolio for the account the link names, not the Discord id', async () => {
        const prisma = fakePortfolio({ ana: 5 }, [5]);
        await syncMember(fakeMember('ana', []), prisma, withCreator, managedWithCreator);
        expect(prisma.asked).toEqual([5]);
    });

    it('does not ask at all when the role has no id configured', async () => {
        const prisma = fakePortfolio({ ana: 5 }, [5]);
        await syncMember(fakeMember('ana', []), prisma, config, managed);
        expect(prisma.asked).toEqual([]);
    });
});
