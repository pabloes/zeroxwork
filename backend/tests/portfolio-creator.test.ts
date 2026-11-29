/**
 * Who the portfolio says is a creator. The website and the bot both read this,
 * so what it answers is the role itself.
 */
import { describe, it, expect } from 'vitest';
import { CREATOR_IDS_SELECT, creatorProjectWhere, creatorUserIds } from '../src/constants/portfolio-creator.js';
import { DISCORD_ROLES, GRANTABLE_ROLES } from '../src/constants/discord-roles.js';

describe('the items that count as yours', () => {
    it('asks only about published ones', () => {
        expect(creatorProjectWhere(5).published).toBe(true);
    });

    it('counts both entering an item and being credited on one', () => {
        expect(creatorProjectWhere(5).OR).toEqual([
            { createdById: 5 },
            { members: { some: { userId: 5 } } },
        ]);
    });
});

describe('the accounts an item speaks for', () => {
    it('names whoever entered it and everyone credited with an account', () => {
        expect(creatorUserIds({ createdById: 1, members: [{ userId: 2 }, { userId: 3 }] }))
            .toEqual([1, 2, 3]);
    });

    it('names the person entering it once, even when they are also credited', () => {
        expect(creatorUserIds({ createdById: 1, members: [{ userId: 1 }] })).toEqual([1]);
    });

    it('skips a credit with no account behind it: there is no role to give', () => {
        expect(creatorUserIds({ createdById: 1, members: [{ userId: null }] })).toEqual([1]);
    });

    it('still names the credits when the account that entered it is gone', () => {
        expect(creatorUserIds({ createdById: null, members: [{ userId: 2 }] })).toEqual([2]);
    });

    it('answers with nobody for an item that is no longer there', () => {
        expect(creatorUserIds(null)).toEqual([]);
        expect(creatorUserIds(undefined)).toEqual([]);
    });

    it('selects exactly what reading those accounts needs', () => {
        expect(CREATOR_IDS_SELECT).toEqual({ createdById: true, members: { select: { userId: true } } });
    });
});

describe('the role behind it', () => {
    it('is earned, so the admin panel never offers it by hand', () => {
        const creator = DISCORD_ROLES.find((role) => role.key === 'zeroxcreator');
        expect(creator?.label).toBe('ZEROxCREATOR');
        expect(creator?.automatic).toBe(true);
        expect(GRANTABLE_ROLES.map((role) => role.key)).not.toContain('zeroxcreator');
    });
});
