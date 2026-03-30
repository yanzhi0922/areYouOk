const { all, get, run, placeholders } = require('../dbUtils');

class Token {
    static async list(includeDisabled = true) {
        const whereSql = includeDisabled ? '' : 'WHERE enabled = 1';
        return all(
            `
                SELECT *
                FROM api_tokens
                ${whereSql}
                ORDER BY enabled DESC, updated_at DESC, id DESC
            `
        );
    }

    static async getEnabled() {
        return this.list(false);
    }

    static async getByIds(tokenIds = []) {
        if (!Array.isArray(tokenIds) || tokenIds.length === 0) {
            return [];
        }

        const ids = tokenIds
            .map((id) => Number(id))
            .filter((id) => Number.isInteger(id) && id > 0);

        if (ids.length === 0) {
            return [];
        }

        const rows = await all(
            `
                SELECT *
                FROM api_tokens
                WHERE id IN (${placeholders(ids.length)})
                ORDER BY enabled DESC, updated_at DESC, id DESC
            `,
            ids
        );

        const orderMap = new Map(ids.map((id, index) => [id, index]));
        return rows.sort((left, right) => (orderMap.get(left.id) || 0) - (orderMap.get(right.id) || 0));
    }

    static async getById(id) {
        return get('SELECT * FROM api_tokens WHERE id = ?', [id]);
    }

    static async getLatestConfigured() {
        return get(
            `
                SELECT *
                FROM api_tokens
                ORDER BY enabled DESC, updated_at DESC, id DESC
                LIMIT 1
            `
        );
    }

    static async create(tokenData) {
        const {
            token,
            name,
            owner = '',
            notes = '',
            provider = 'zhipu',
            enabled = true
        } = tokenData;

        const result = await run(
            `
                INSERT INTO api_tokens (
                    token, provider, name, owner, notes, enabled, created_at, updated_at
                ) VALUES (
                    ?, ?, ?, ?, ?, ?, datetime(CURRENT_TIMESTAMP, 'localtime'), datetime(CURRENT_TIMESTAMP, 'localtime')
                )
            `,
            [token, provider, name, owner, notes, enabled ? 1 : 0]
        );

        return this.getById(result.lastID);
    }

    static async update(id, tokenData) {
        const fields = [];
        const params = [];

        if (Object.prototype.hasOwnProperty.call(tokenData, 'token')) {
            fields.push('token = ?');
            params.push(tokenData.token);
        }

        if (Object.prototype.hasOwnProperty.call(tokenData, 'name')) {
            fields.push('name = ?');
            params.push(tokenData.name);
        }

        if (Object.prototype.hasOwnProperty.call(tokenData, 'owner')) {
            fields.push('owner = ?');
            params.push(tokenData.owner || '');
        }

        if (Object.prototype.hasOwnProperty.call(tokenData, 'notes')) {
            fields.push('notes = ?');
            params.push(tokenData.notes || '');
        }

        if (Object.prototype.hasOwnProperty.call(tokenData, 'enabled')) {
            fields.push('enabled = ?');
            params.push(tokenData.enabled ? 1 : 0);
        }

        if (Object.prototype.hasOwnProperty.call(tokenData, 'provider')) {
            fields.push('provider = ?');
            params.push(tokenData.provider || 'zhipu');
        }

        if (fields.length === 0) {
            return this.getById(id);
        }

        fields.push("updated_at = datetime(CURRENT_TIMESTAMP, 'localtime')");
        params.push(id);

        await run(
            `
                UPDATE api_tokens
                SET ${fields.join(', ')}
                WHERE id = ?
            `,
            params
        );

        return this.getById(id);
    }

    static async deleteById(id) {
        return run('DELETE FROM api_tokens WHERE id = ?', [id]);
    }

    static async deleteAll() {
        return run('DELETE FROM api_tokens');
    }

    static async touchValidated(id) {
        await run(
            `
                UPDATE api_tokens
                SET
                    last_validated_at = datetime(CURRENT_TIMESTAMP, 'localtime'),
                    updated_at = datetime(CURRENT_TIMESTAMP, 'localtime')
                WHERE id = ?
            `,
            [id]
        );
    }

    static async touchLastSync(id) {
        await run(
            `
                UPDATE api_tokens
                SET
                    last_sync_at = datetime(CURRENT_TIMESTAMP, 'localtime'),
                    updated_at = datetime(CURRENT_TIMESTAMP, 'localtime')
                WHERE id = ?
            `,
            [id]
        );
    }

    static async getStatus() {
        const counts = await get(
            `
                SELECT
                    COUNT(*) AS totalCount,
                    SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS enabledCount
                FROM api_tokens
            `
        );

        const latestToken = await this.getLatestConfigured();

        return {
            totalCount: counts?.totalCount || 0,
            enabledCount: counts?.enabledCount || 0,
            configured: (counts?.totalCount || 0) > 0,
            latestToken
        };
    }

    static async saveLegacy(tokenData) {
        const existingTokens = await this.list(true);

        if (existingTokens.length === 0) {
            return this.create({
                token: tokenData.token,
                name: tokenData.name || '默认 Key',
                owner: tokenData.owner || '',
                notes: tokenData.notes || '',
                enabled: true
            });
        }

        if (existingTokens.length === 1) {
            return this.update(existingTokens[0].id, {
                token: tokenData.token,
                name: tokenData.name || existingTokens[0].name || '默认 Key',
                owner: tokenData.owner ?? existingTokens[0].owner ?? '',
                notes: tokenData.notes ?? existingTokens[0].notes ?? '',
                enabled: true
            });
        }

        return this.create({
            token: tokenData.token,
            name: tokenData.name || `Key ${existingTokens.length + 1}`,
            owner: tokenData.owner || '',
            notes: tokenData.notes || '',
            enabled: true
        });
    }
}

module.exports = Token;
