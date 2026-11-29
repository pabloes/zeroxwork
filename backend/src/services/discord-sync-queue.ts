import { prisma } from '../db';
import { CREATOR_IDS_SELECT, creatorUserIds } from '../constants/portfolio-creator.js';

/**
 * Why a member needs looking at. It matters: the bot only takes a role away for
 * 'unlinked' and 'grant_changed', and only from the account the row names. A
 * role nobody queued a removal for is never touched, so one given by hand in
 * Discord stays.
 */
export type SyncReason = 'linked' | 'unlinked' | 'grant_changed';

/**
 * Ask the bot to re-check one Discord account.
 *
 * Never throws: a queue problem must not break linking for the person doing
 * it. A link that fails to queue still gets its role on the bot's next pass.
 * An unlink that fails to queue does not lose it: nothing else removes roles.
 */
export async function enqueueDiscordSync(discordId: string, reason: SyncReason): Promise<void> {
    try {
        await prisma.discordSyncJob.create({ data: { discordId, reason } });
    } catch (error) {
        console.error(`Could not queue Discord sync (${reason}); the reconcile will catch it`);
    }
}

/**
 * Same, for a ZEROxWORK user: looks up their linked Discord account first.
 * Used when a role grant changes in the admin panel.
 */
export async function enqueueDiscordSyncForUser(userId: number, reason: SyncReason): Promise<void> {
    try {
        const link = await prisma.discordLink.findUnique({
            where: { userId },
            select: { discordId: true },
        });
        if (link) await enqueueDiscordSync(link.discordId, reason);
    } catch (error) {
        console.error('Could not queue Discord sync for user; the reconcile will catch it');
    }
}

/**
 * Everybody whose ZEROxCREATOR standing one portfolio item decides: whoever
 * entered it and everyone credited on it with an account.
 *
 * Call it whenever an item is published, unpublished, re-credited or taken
 * down. The role is read off the portfolio rather than granted, so the bot has
 * to look again -- and for the losing half it is the only way, because the
 * periodic reconcile never takes a role away: only a queued row does.
 *
 * On a delete, call it BEFORE the row goes, while there is still something to
 * read. On a credit change, call it on both sides of the save: the member who
 * was dropped is not in the project afterwards.
 */
export async function enqueueCreatorSyncForProject(projectId: number): Promise<void> {
    try {
        const project = await prisma.project.findUnique({
            where: { id: projectId },
            select: CREATOR_IDS_SELECT,
        });
        await enqueueCreatorSync(creatorUserIds(project));
    } catch (error) {
        console.error('Could not read a project to queue the creator role; the next publish or reconcile will');
    }
}

/** Same for a set of accounts already in hand. */
export async function enqueueCreatorSync(userIds: Iterable<number>): Promise<void> {
    for (const userId of new Set(userIds)) {
        await enqueueDiscordSyncForUser(userId, 'grant_changed');
    }
}
