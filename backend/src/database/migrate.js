const { all, get, run } = require('./dbUtils');

async function addColumnIfMissing(tableName, columnName, definition) {
    const columns = await all(`PRAGMA table_info(${tableName})`);
    const exists = columns.some((column) => column.name === columnName);

    if (!exists) {
        await run(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
    }
}

async function ensureApiTokenColumns() {
    await addColumnIfMissing('api_tokens', 'name', 'TEXT');
    await addColumnIfMissing('api_tokens', 'owner', 'TEXT');
    await addColumnIfMissing('api_tokens', 'notes', 'TEXT');
    await addColumnIfMissing('api_tokens', 'enabled', 'INTEGER NOT NULL DEFAULT 1');
    await addColumnIfMissing('api_tokens', 'last_validated_at', 'DATETIME');
    await addColumnIfMissing('api_tokens', 'last_sync_at', 'DATETIME');
}

async function ensureExpenseBillColumns() {
    await addColumnIfMissing('expense_bills', 'source_token_id', 'INTEGER');
    await addColumnIfMissing('expense_bills', 'source_token_name', 'TEXT');
    await addColumnIfMissing('expense_bills', 'source_token_owner', 'TEXT');
}

async function ensureSyncHistoryColumns() {
    await addColumnIfMissing('sync_history', 'token_id', 'INTEGER');
    await addColumnIfMissing('sync_history', 'token_name', 'TEXT');
    await addColumnIfMissing('sync_history', 'token_owner', 'TEXT');
}

async function normalizeTokenRecords() {
    const tokens = await all('SELECT * FROM api_tokens ORDER BY id ASC');

    if (tokens.length === 0) {
        return [];
    }

    for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        const fallbackName = tokens.length === 1 ? '默认 Key' : `Key ${index + 1}`;

        await run(
            `
                UPDATE api_tokens
                SET
                    provider = COALESCE(provider, 'zhipu'),
                    name = COALESCE(NULLIF(name, ''), ?),
                    owner = COALESCE(owner, ''),
                    notes = COALESCE(notes, ''),
                    enabled = COALESCE(enabled, 1),
                    updated_at = COALESCE(updated_at, datetime(CURRENT_TIMESTAMP, 'localtime'))
                WHERE id = ?
            `,
            [fallbackName, token.id]
        );
    }

    return all('SELECT * FROM api_tokens ORDER BY id ASC');
}

async function backfillLegacyBills(tokens) {
    if (tokens.length !== 1) {
        return;
    }

    const token = tokens[0];
    await run(
        `
            UPDATE expense_bills
            SET
                source_token_id = ?,
                source_token_name = COALESCE(NULLIF(source_token_name, ''), ?),
                source_token_owner = COALESCE(source_token_owner, ?)
            WHERE source_token_id IS NULL
        `,
        [token.id, token.name || '默认 Key', token.owner || '']
    );
}

async function deduplicateBills() {
    const duplicateRow = await get(
        `
            SELECT COUNT(*) AS duplicate_count
            FROM expense_bills
            WHERE billing_no IS NOT NULL
        `
    );

    if (!duplicateRow || duplicateRow.duplicate_count === 0) {
        return;
    }

    await run(
        `
            DELETE FROM expense_bills
            WHERE rowid IN (
                SELECT candidate.rowid
                FROM expense_bills AS candidate
                JOIN (
                    SELECT
                        COALESCE(source_token_id, -1) AS normalized_token_id,
                        billing_no,
                        MIN(rowid) AS keep_rowid,
                        COUNT(*) AS duplicate_count
                    FROM expense_bills
                    WHERE billing_no IS NOT NULL
                    GROUP BY COALESCE(source_token_id, -1), billing_no
                    HAVING COUNT(*) > 1
                ) AS duplicates
                    ON COALESCE(candidate.source_token_id, -1) = duplicates.normalized_token_id
                    AND candidate.billing_no = duplicates.billing_no
                WHERE candidate.rowid <> duplicates.keep_rowid
            )
        `
    );
}

async function ensureIndexes() {
    await run('CREATE INDEX IF NOT EXISTS idx_bills_source_token_id ON expense_bills(source_token_id)');
    await run('CREATE INDEX IF NOT EXISTS idx_bills_source_token_name ON expense_bills(source_token_name)');
    await run(
        `
            CREATE UNIQUE INDEX IF NOT EXISTS idx_bills_token_billing_no
            ON expense_bills(source_token_id, billing_no)
            WHERE source_token_id IS NOT NULL AND billing_no IS NOT NULL
        `
    );

    await run('CREATE INDEX IF NOT EXISTS idx_sync_history_token_id ON sync_history(token_id)');
    await run('CREATE INDEX IF NOT EXISTS idx_api_tokens_enabled ON api_tokens(enabled)');
    await run('CREATE INDEX IF NOT EXISTS idx_api_tokens_updated_at ON api_tokens(updated_at)');
}

async function runMigrations() {
    await ensureApiTokenColumns();
    await ensureExpenseBillColumns();
    await ensureSyncHistoryColumns();

    const tokens = await normalizeTokenRecords();
    await backfillLegacyBills(tokens);
    await deduplicateBills();
    await ensureIndexes();
}

module.exports = {
    runMigrations
};
