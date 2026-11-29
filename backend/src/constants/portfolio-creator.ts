/**
 * What makes somebody a ZEROxCREATOR.
 *
 * The role is not granted, it is read off the portfolio: have one published
 * item to your name and you have it, lose the last one and you lose it. Both
 * the website and the bot have to agree on "to your name", so the filter lives
 * here, in a file with no imports -- the bot reads the database with its own
 * Prisma client and imports this the same way it imports the role list.
 *
 * "To your name" means either side of the distinction the Project model draws:
 * `createdById` is whoever entered the item, `members` is whoever made the
 * thing. Both are creators of a published portfolio item.
 *
 * Worth knowing: anyone may credit anyone, so crediting an account on a
 * published item hands it the role. That is deliberate -- a team should not
 * have one creator and four bystanders -- but it does mean the role can be
 * given away by crediting, not only earned.
 */

/** Prisma `where` for the published items that count as this person's. */
export function creatorProjectWhere(userId: number) {
    return {
        published: true,
        OR: [
            { createdById: userId },
            { members: { some: { userId } } },
        ],
    };
}

/** Prisma `select` for everyone a project's publication state speaks for. */
export const CREATOR_IDS_SELECT = {
    createdById: true,
    members: { select: { userId: true } },
} as const;

/**
 * The accounts a project can win or cost the role: whoever entered it plus
 * everyone credited on it who has one. Shaped so it can be fed either the
 * project as the database has it now or as it is about to be.
 */
export function creatorUserIds(project: {
    createdById: number | null;
    members: { userId: number | null }[];
} | null | undefined): number[] {
    if (!project) return [];
    const ids = new Set<number>();
    if (project.createdById !== null) ids.add(project.createdById);
    for (const member of project.members) {
        if (member.userId !== null) ids.add(member.userId);
    }
    return [...ids];
}
