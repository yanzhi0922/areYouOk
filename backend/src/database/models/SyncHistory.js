const { all, get, run, placeholders } = require('../dbUtils');

class SyncHistory {
    static async create(historyData) {
        const {
            sync_type,
            billing_month,
            token_id = null,
            token_name = '',
            token_owner = '',
            status,
            synced_count = 0,
            failed_count = 0,
            total_count = 0,
            message = '',
            duration = 0
        } = historyData;

        const result = await run(
            `
                INSERT INTO sync_history (
                    sync_type,
                    billing_month,
                    token_id,
                    token_name,
                    token_owner,
                    status,
                    synced_count,
                    failed_count,
                    total_count,
                    message,
                    duration
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `,
            [
                sync_type,
                billing_month,
                token_id,
                token_name,
                token_owner,
                status,
                synced_count,
                failed_count,
                total_count,
                message,
                duration
            ]
        );

        return get('SELECT * FROM sync_history WHERE id = ?', [result.lastID]);
    }

    static async findByTypePaginated(syncType, limit = 10, offset = 0, tokenIds = []) {
        const clauses = ['sync_type = ?'];
        const params = [syncType];

        if (Array.isArray(tokenIds) && tokenIds.length > 0) {
            clauses.push(`token_id IN (${placeholders(tokenIds.length)})`);
            params.push(...tokenIds);
        }

        const whereSql = `WHERE ${clauses.join(' AND ')}`;
        const countResult = await get(
            `
                SELECT COUNT(*) AS total
                FROM sync_history
                ${whereSql}
            `,
            params
        );

        const rows = await all(
            `
                SELECT *
                FROM sync_history
                ${whereSql}
                ORDER BY sync_time DESC, id DESC
                LIMIT ? OFFSET ?
            `,
            [...params, limit, offset]
        );

        return {
            data: rows,
            total: countResult?.total || 0
        };
    }

    static async findAll(limit = 50) {
        return all(
            `
                SELECT *
                FROM sync_history
                ORDER BY sync_time DESC, id DESC
                LIMIT ?
            `,
            [limit]
        );
    }

    static async cleanOldRecords(days = 30) {
        return run(
            `
                DELETE FROM sync_history
                WHERE sync_time < datetime('now', '-' || ? || ' days')
            `,
            [days]
        );
    }
}

module.exports = SyncHistory;
