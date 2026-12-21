import { describe, expect, it } from 'vitest';
import { buildGreeting, greetJoinsFromEnv } from '../src/greeting.js';
import { MAX_MESSAGE_LENGTH } from '../src/welcome.js';

const MEMBER = '1568176973648363650';
const WELCOME_CHANNEL = '1570126707178995752';

describe('greeting for whoever joins', () => {
    it('greets the newcomer by mention, and pings nobody else', () => {
        const greeting = buildGreeting(MEMBER, { linked: false, welcomeChannelId: WELCOME_CHANNEL });
        expect(greeting.content.startsWith(`Welcome <@${MEMBER}>`)).toBe(true);
        expect(greeting.allowedMentions).toEqual({ users: [MEMBER] });
    });

    it('tells someone who has not linked where to read and where to link, without a preview', () => {
        const { content } = buildGreeting(MEMBER, { linked: false, welcomeChannelId: WELCOME_CHANNEL });
        expect(content).toContain(`<#${WELCOME_CHANNEL}>`);
        expect(content).toContain('<https://zeroxwork.com/account>');
    });

    it('does not ask someone already linked to link again', () => {
        const { content } = buildGreeting(MEMBER, { linked: true, welcomeChannelId: WELCOME_CHANNEL });
        expect(content).toContain('already linked');
        expect(content).not.toContain('zeroxwork.com/account');
    });

    it.each([null, undefined])('leaves the welcome channel out when the server has none (%s)', (welcomeChannelId) => {
        const { content } = buildGreeting(MEMBER, { linked: false, welcomeChannelId });
        expect(content).not.toContain('<#');
        expect(content).toContain('<https://zeroxwork.com/account>');
    });

    it.each([true, false])('fits in one Discord message (linked: %s)', (linked) => {
        const { content } = buildGreeting(MEMBER, { linked, welcomeChannelId: WELCOME_CHANNEL });
        expect(content.length).toBeLessThanOrEqual(MAX_MESSAGE_LENGTH);
        expect(content).not.toContain('\n');
    });
});

describe('the switch', () => {
    it('is on when nothing is set', () => {
        expect(greetJoinsFromEnv({})).toBe(true);
        expect(greetJoinsFromEnv({ DISCORD_GREET_JOINS: '' })).toBe(true);
    });

    it('goes off only on an explicit false', () => {
        expect(greetJoinsFromEnv({ DISCORD_GREET_JOINS: 'false' })).toBe(false);
        expect(greetJoinsFromEnv({ DISCORD_GREET_JOINS: ' FALSE ' })).toBe(false);
        expect(greetJoinsFromEnv({ DISCORD_GREET_JOINS: '0' })).toBe(true);
        expect(greetJoinsFromEnv({ DISCORD_GREET_JOINS: 'true' })).toBe(true);
    });
});
