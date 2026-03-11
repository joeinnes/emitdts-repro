// Shared runtime code — lives outside src/lib (the Svelte libRoot).
// A real library might have its core logic here, with Svelte bindings in src/lib.

export interface DbConfig {
    name: string;
}

export class Db {
    constructor(public readonly config: DbConfig) {}

    query(sql: string): unknown[] {
        return [];
    }
}

export function createDb(config: DbConfig): Db {
    return new Db(config);
}
