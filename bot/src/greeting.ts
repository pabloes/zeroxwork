/**
 * The line the bot writes in the help channel when somebody joins.
 *
 * It is not there to be polite: someone who has just walked in sees three
 * channels and no reason for it. The mention brings them to the one channel
 * they can write in, and the text says what to do next.
 *
 * English only. Discord does not say what language a member speaks when they
 * join (it does on a button press, which is how #welcome answers in five), and
 * English is the server's first language and the fallback everywhere else.
 *
 * Pure on purpose: sending it lives in greeting-send.ts.
 */

/** Where a newcomer links their account. Wrapped in <> so it does not unfurl. */
const LINK_URL = '<https://zeroxwork.com/account>';

export interface Greeting {
    content: string;
    /** Only the newcomer is pinged, whatever their name contains. */
    allowedMentions: { users: string[] };
}

export interface GreetingContext {
    /** Already linked on the website: their roles arrive with them. */
    linked: boolean;
    /** The channel with the multilingual welcome, when the server has one. */
    welcomeChannelId?: string | null;
}

export function buildGreeting(memberId: string, { linked, welcomeChannelId }: GreetingContext): Greeting {
    const hello = `Welcome <@${memberId}> 👋`;
    const welcome = welcomeChannelId ? ` Pick your language in <#${welcomeChannelId}> to see what this place is.` : '';

    const next = linked
        ? ' Your account is already linked: the rest of the channels will appear in a few seconds. Questions? Ask right here.'
        : ` Link your account at ${LINK_URL} to open the rest of the server. Stuck? Ask right here.`;

    return {
        content: `${hello}${welcome}${next}`,
        allowedMentions: { users: [memberId] },
    };
}

/**
 * On unless somebody says "false" on purpose. It is the switch for a raid: one
 * greeting per arrival means one ping per account, and this stops them with a
 * variable instead of a deploy.
 */
export function greetJoinsFromEnv(env: Record<string, string | undefined> = process.env): boolean {
    return (env.DISCORD_GREET_JOINS?.trim().toLowerCase() ?? 'true') !== 'false';
}
