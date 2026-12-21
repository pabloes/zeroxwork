import { ChannelType, PermissionFlagsBits, type GuildMember, type TextChannel } from 'discord.js';
import { buildGreeting } from './greeting.js';
import { HELP_CHANNEL_NAME } from './welcome.js';

/**
 * Greet whoever just joined, in the help channel.
 *
 * Never throws: it runs next to the join mail and the role sync, and none of
 * the three may cost the others. It answers with what went wrong, for the log,
 * or with null when the greeting is up.
 */
export async function greetNewMember(member: GuildMember, linked: boolean): Promise<string | null> {
    try {
        const { guild } = member;
        const channel = guild.channels.cache.find(
            (candidate): candidate is TextChannel =>
                candidate.type === ChannelType.GuildText && candidate.name === HELP_CHANNEL_NAME,
        );
        if (!channel) {
            return `${member.user.tag} not greeted: there is no #${HELP_CHANNEL_NAME} channel`;
        }

        const me = guild.members.me ?? await guild.members.fetchMe();
        if (!channel.permissionsFor(me).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
            return `${member.user.tag} not greeted: the bot cannot write in #${channel.name}`;
        }

        await channel.send(buildGreeting(member.id, { linked, welcomeChannelId: guild.rulesChannelId }));
        return null;
    } catch (error) {
        return `${member.user.tag} not greeted: ${error instanceof Error ? error.message : 'unknown error'}`;
    }
}
