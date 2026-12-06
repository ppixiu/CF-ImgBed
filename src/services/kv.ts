/**
 * Iterates through all pages of a KV namespace prefix listing using cursors.
 */
export async function listAllKvKeys<Metadata = unknown>(
    kv: KVNamespace,
    prefix: string,
): Promise<KVNamespaceListKey<Metadata, string>[]> {
    const allKeys: KVNamespaceListKey<Metadata, string>[] = [];
    let cursor: string | undefined = undefined;

    while (true) {
        const result: KVNamespaceListResult<Metadata, string> =
            await kv.list<Metadata>({
                prefix,
                cursor,
            });
        allKeys.push(...result.keys);
        if (result.list_complete || !result.cursor) {
            break;
        }
        cursor = result.cursor;
    }

    return allKeys;
}

/**
 * Concurrently fetches and JSON-parses multiple KV keys in bounded chunks.
 */
export async function batchGetKvJson<T>(
    kv: KVNamespace,
    keys: string[],
    concurrency: number = 20,
): Promise<Array<{ key: string; value: T | null }>> {
    const results: Array<{ key: string; value: T | null }> = [];

    for (let i = 0; i < keys.length; i += concurrency) {
        const chunk = keys.slice(i, i + concurrency);
        const chunkResults = await Promise.all(
            chunk.map(async (key) => {
                try {
                    const raw = await kv.get(key, 'text');
                    if (!raw) return { key, value: null };
                    return { key, value: JSON.parse(raw) as T };
                } catch (error) {
                    console.error(
                        `Failed to read/parse KV key "${key}":`,
                        error,
                    );
                    return { key, value: null };
                }
            }),
        );
        results.push(...chunkResults);
    }

    return results;
}
