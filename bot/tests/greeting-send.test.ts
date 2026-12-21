import { describe, expect, it, vi } from 'vitest';
import { ChannelType } from 'discord.js';
import { greetNewMember } from '../src/greeting-send.js';
import { HELP_CHANNEL_NAME } from '../src/welcome.js';

const MEMBER_ID = '1568176973648363650';
const RULES_ID = '1570126707178995752';

function channel(name: string, { canWrite = true, send = vi.fn(async () => ({})) } = {}) {
    return {
        type: ChannelType.GuildText,
        name,
        permissionsFor: () => ({ has: () => canWrite }),
        send,
    };
}

/** As much of a GuildMember as greetNewMember looks at. */
function member(channels: ReturnType<typeof channel>[]) {
    return {
        id: MEMBER_ID,
        user: { tag: 'newcomer' },
        guild: {
            rulesChannelId: RULES_ID,
            channels: { cache: { find: (test: (c: unknown) => boolean) => channels.find(test) } },
            members: { me: {} },
        },
    } as never;
}

describe('sending the greeting', () => {
    it('writes it in the help channel, pinging only the newcomer', async () => {
        const help = channel(HELP_CHANNEL_NAME);
        const other = channel('projects');

        expect(await greetNewMember(member([other, help]), false)).toBeNull();
        expect(other.send).not.toHaveBeenCalled();
        expect(help.send).toHaveBeenCalledTimes(1);
        const [sent] = help.send.mock.calls[0] as unknown as [{ content: string; allowedMentions: unknown }];
        expect(sent.content).toContain(`<@${MEMBER_ID}>`);
        expect(sent.content).toContain(`<#${RULES_ID}>`);
        expect(sent.allowedMentions).toEqual({ users: [MEMBER_ID] });
    });

    it('says so, and sends nothing, when the channel has been renamed', async () => {
        const old = channel('help');
        const said = await greetNewMember(member([old]), false);
        expect(said).toContain('not greeted');
        expect(said).toContain(`#${HELP_CHANNEL_NAME}`);
        expect(old.send).not.toHaveBeenCalled();
    });

    it('says so when the bot cannot write there', async () => {
        const help = channel(HELP_CHANNEL_NAME, { canWrite: false });
        expect(await greetNewMember(member([help]), true)).toContain('cannot write');
        expect(help.send).not.toHaveBeenCalled();
    });

    it('never throws when Discord refuses the message', async () => {
        const help = channel(HELP_CHANNEL_NAME, { send: vi.fn(async () => { throw new Error('Missing Access'); }) });
        expect(await greetNewMember(member([help]), false)).toBe('newcomer not greeted: Missing Access');
    });
});
