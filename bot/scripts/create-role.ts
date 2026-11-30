/**
 * Creates one of the managed roles in the guild, so nobody has to do it by
 * hand and get the hierarchy wrong.
 *
 *   npx tsx scripts/create-role.ts zeroxcreator            # dry run
 *   npx tsx scripts/create-role.ts zeroxcreator --apply    # creates it
 *
 * Needs DISCORD_BOT_TOKEN and DISCORD_GUILD_ID in bot/.env, and Manage Roles
 * on the bot, which it already has.
 *
 * Two things it does that a human forgets:
 *
 * It creates the role with no permissions at all. A role handed out
 * automatically to everyone who publishes something must not be able to do
 * anything; what it is for is being recognisable.
 *
 * And it puts the role directly below the bot's own, because Discord answers
 * 403 for anything above it -- the step that is forgotten every single time.
 *
 * Idempotent: a role with that name already there is reported, never a second
 * one. It never deletes a role and never touches anybody's roles.
 */
import { Client, GatewayIntentBits } from 'discord.js';
import dotenv from 'dotenv';
import { DISCORD_ROLES, findRole } from '../../backend/src/constants/discord-roles';

dotenv.config();

const APPLY = process.argv.includes('--apply');
const key = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
const token = process.env.DISCORD_BOT_TOKEN?.trim();
const guildId = process.env.DISCORD_GUILD_ID?.trim();

/** ZEROxWORK orange. Changing it afterwards in Discord costs nothing. */
const COLOUR = 0xEF8D28;

if (!token || !guildId) {
    console.error('Set DISCORD_BOT_TOKEN and DISCORD_GUILD_ID in bot/.env first.');
    process.exit(1);
}

const definition = key ? findRole(key) : undefined;
if (!definition) {
    console.error(`Which role? One of: ${DISCORD_ROLES.map((role) => role.key).join(', ')}`);
    process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('clientReady', async () => {
    try {
        const guild = await client.guilds.fetch(guildId);
        const roles = await guild.roles.fetch();
        const me = await guild.members.fetchMe();
        const botTop = me.roles.highest;

        console.log(`\nGuild: ${guild.name}`);
        console.log(`Role: ${definition.label}  (key ${definition.key}, variable ${definition.env})`);
        console.log(`Bot's highest role: ${botTop.name} (position ${botTop.position})\n`);

        const existing = [...roles.values()].find(
            (role) => role.name.toLowerCase() === definition.label.toLowerCase(),
        );

        if (existing) {
            const reachable = botTop.comparePositionTo(existing) > 0;
            console.log(`Already there: ${existing.name} (${existing.id}), position ${existing.position}`);
            console.log(reachable
                ? 'The bot can manage it. Nothing to do.'
                : 'But it sits ABOVE the bot: drag the bot\'s role over it, or Discord answers 403.');
            console.log(`\n${definition.env}=${existing.id}\n`);
            return;
        }

        const plan = {
            name: definition.label,
            // `colors`, not the old `color`: discord.js deprecated the flat one
            // when Discord gave roles their gradient fields.
            colors: { primaryColor: COLOUR },
            permissions: [] as [],
            hoist: false,
            mentionable: false,
            // Inserting at the bot's own position pushes the bot up one, so the
            // new role ends up directly below it: manageable, and above the
            // member role, which is what decides whose colour a name shows.
            // If Discord ignores it the role lands at the bottom, which is
            // still below the bot -- the only placement that would break
            // anything is above it, and that cannot happen from here.
            position: Math.max(1, botTop.position),
            reason: 'Managed by the ZEROxWORK bot: earned by publishing a portfolio item',
        };

        if (!APPLY) {
            console.log('Dry run. Would create:');
            console.log(`  name        ${plan.name}`);
            console.log(`  colour      #${COLOUR.toString(16).toUpperCase()}`);
            console.log('  permissions none at all');
            console.log('  hoist       no (not shown as its own group in the member list)');
            console.log('  mentionable no');
            console.log(`  position    ${plan.position}, which puts it just below ${botTop.name} (that one moves up one)`);
            console.log('\nNothing was changed. Run it again with --apply to create it.\n');
            return;
        }

        const role = await guild.roles.create(plan);
        console.log(`Created ${role.name} (${role.id}) at position ${role.position}.`);
        console.log('\nPut this where the bot reads its environment (CapRover, and bot/.env for local):');
        console.log(`\n${definition.env}=${role.id}\n`);
        console.log('The bot gives the role out on its next reconcile, or at boot. Nothing to backfill.\n');
    } catch (error) {
        console.error('Failed:', error instanceof Error ? error.message : error);
        process.exitCode = 1;
    } finally {
        client.destroy();
    }
});

client.login(token).catch((error) => {
    console.error('Login failed:', error.message);
    process.exit(1);
});
