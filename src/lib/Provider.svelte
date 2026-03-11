<script lang="ts">
    // Imports from outside libRoot (src/lib) — this is the trigger for the bug.
    // Real-world example: jazz-tools imports from ../runtime/ in JazzSvelteProvider.svelte.
    import { createDb, type DbConfig } from '../runtime/db.js';

    export let config: DbConfig;

    const db = createDb(config);
</script>

<slot />
