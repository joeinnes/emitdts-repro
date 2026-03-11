/**
 * Workaround for: https://github.com/sveltejs/language-tools/issues/2182
 * Fix (pending):  https://github.com/sveltejs/language-tools/pull/2965
 *
 * svelte-package runs emitDts with libRoot = src/lib. When a component in
 * src/lib imports a TypeScript module from outside that directory (e.g.
 * src/runtime/db.ts), TypeScript emits a declaration file for it using an
 * absolute path — because the file is outside rootDir. emitDts does not
 * filter these out, so src/runtime/db.d.ts is written next to the source.
 *
 * This script removes those spurious declaration files from src/ after the
 * build. Without it, the stray files accumulate and confuse tooling.
 *
 * Once the fix in PR #2965 is merged and released, this script can be deleted
 * and the build script simplified back to just `svelte-package -i src/lib -o dist/lib`.
 */

import { access, readdir, rm } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const srcDir = join(packageRoot, 'src');

async function fileExists(path) {
    try {
        await access(path, fsConstants.F_OK);
        return true;
    } catch {
        return false;
    }
}

async function collectFiles(dir, out = []) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        const fullPath = join(dir, entry.name);
        if (entry.isDirectory()) {
            await collectFiles(fullPath, out);
        } else {
            out.push(fullPath);
        }
    }
    return out;
}

async function cleanupSpuriousDeclarations() {
    const files = await collectFiles(srcDir);
    const declarationFiles = files.filter((f) => f.endsWith('.d.ts'));

    let removed = 0;
    for (const declarationPath of declarationFiles) {
        const basePath = declarationPath.slice(0, -'.d.ts'.length);
        const sourceExists =
            (await fileExists(`${basePath}.ts`)) || (await fileExists(`${basePath}.tsx`));
        if (!sourceExists) continue;

        await rm(declarationPath, { force: true });
        await rm(`${declarationPath}.map`, { force: true });
        removed++;
    }

    if (removed > 0) {
        console.log(`[cleanup] removed ${removed} spurious declaration file(s) from src/`);
    } else {
        console.log('[cleanup] nothing to remove');
    }
}

await cleanupSpuriousDeclarations();
