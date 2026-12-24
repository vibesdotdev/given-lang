// What the pages tell people to type. tests/first-steps.test.ts runs it as it stands.

/** How to get from sentences to a page in a browser. */
export const RUN = `# The program
curl -fsSO https://given.vibes.dev/samples/repairs.given

# What makes a Svelte app of it
given add svelte

# The app, and again after each sentence you change
given run repairs.given`
/** The same, with what comes before it. */
export const STEPS = `# Install it
curl -fsSL https://given.vibes.dev/install.sh | sh

# Get the workshops program from this site, and check it
curl -fsSO https://given.vibes.dev/site/programs/workshops.given
given check workshops.given

# Get what makes a Svelte app of it, and run that
given add svelte
given run workshops.given`
