const { db, all, get, run, placeholders } = require('../dbUtils');

const BILL_COLUMNS = [
    'billing_no',
    'billing_date',
    'billing_time',
    'order_no',
    'customer_id',
    'api_key',
    'model_code',
    'model_product_type',
    'model_product_subtype',
    'model_product_code',
    'model_product_name',
    'payment_type',
    'start_time',
    'end_time',
    'business_id',
    'cost_price',
    'cost_unit',
    'usage_count',
    'usage_exempt',
    'usage_unit',
    'currency',
    'settlement_amount',
    'gift_deduct_amount',
    'due_amount',
    'paid_amount',
    'unpaid_amount',
    'billing_status',
    'invoicing_amount',
    'invoiced_amount',
    'token_account_id',
    'token_resource_no',
    'token_resource_name',
    'deduct_usage',
    'deduct_after',
    'time_window',
    'time_window_start',
    'time_window_end',
    'original_amount',
    'original_cost_price',
    'api_usage',
    'discount_rate',
    'discount_type',
    'credit_pay_amount',
    'token_type',
    'cash_amount',
    'third_party',
    'transaction_time',
    'source_token_id',
    'source_token_name',
    'source_token_owner'
];

function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'
        .replace(/[xy]/g, (char) => {
            const random = Math.floor(Math.random() * 16);
            const value = char === 'x' ? random : (random & 0x3) | 0x8;
            return value.toString(16);
        })
        .replace(/-/g, '');
}

function formatLocalDateTime(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

function getRelativeTime(hours = 0, days = 0) {
    const date = new Date();
    if (hours) {
        date.setHours(date.getHours() - hours);
    }
    if (days) {
        date.setDate(date.getDate() - days);
    }
    return formatLocalDateTime(date);
}

function normalizeTokenIds(tokenIds) {
    if (!tokenIds) {
        return [];
    }

    const rawValues = Array.isArray(tokenIds)
        ? tokenIds
        : String(tokenIds)
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean);

    return rawValues
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value > 0);
}

function buildInsertParams(billData, id = generateUUID()) {
    return [id, ...BILL_COLUMNS.map((column) => billData[column] ?? null)];
}

function buildWhereClause(options = {}) {
    const clauses = [];
    const params = [];
    const tokenIds = normalizeTokenIds(options.tokenIds);

    if (options.productNames && Array.isArray(options.productNames) && options.productNames.length > 0) {
        clauses.push(`model_product_name IN (${placeholders(options.productNames.length)})`);
        params.push(...options.productNames);
    } else if (options.productName) {
        clauses.push('model_product_name = ?');
        params.push(options.productName);
    }

    if (options.startDate) {
        clauses.push('transaction_time >= ?');
        params.push(`${options.startDate} 00:00:00`);
    }

    if (options.endDate) {
        clauses.push('transaction_time <= ?');
        params.push(`${options.endDate} 23:59:59`);
    }

    if (tokenIds.length > 0) {
        clauses.push(`source_token_id IN (${placeholders(tokenIds.length)})`);
        params.push(...tokenIds);
    }

    return {
        whereSql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
        params,
        tokenIds
    };
}

async function getSingleValue(sql, params = [], key) {
    const row = await get(sql, params);
    if (!row) {
        return 0;
    }

    return row[key] || 0;
}

class Bill {
    static async create(billData) {
        const normalizedData = { ...billData };

        if (normalizedData.source_token_id != null && normalizedData.billing_no) {
            const updateResult = await run(
                `
                    UPDATE expense_bills
                    SET ${BILL_COLUMNS.map((column) => `${column} = ?`).join(', ')}
                    WHERE source_token_id = ? AND billing_no = ?
                `,
                [
                    ...BILL_COLUMNS.map((column) => normalizedData[column] ?? null),
                    normalizedData.source_token_id,
                    normalizedData.billing_no
                ]
            );

            if (updateResult.changes > 0) {
                return {
                    billing_no: normalizedData.billing_no,
                    changes: updateResult.changes,
                    updated: true
                };
            }
        }

        const id = generateUUID();
        const insertResult = await run(
            `
                INSERT INTO expense_bills (
                    id,
                    ${BILL_COLUMNS.join(', ')}
                ) VALUES (
                    ?,
                    ${placeholders(BILL_COLUMNS.length)}
                )
            `,
            buildInsertParams(normalizedData, id)
        );

        return {
            id,
            billing_no: normalizedData.billing_no,
            changes: insertResult.changes,
            inserted: true
        };
    }

    static replaceForToken(tokenId, bills = []) {
        const normalizedBills = bills.map((bill) => ({
            ...bill,
            source_token_id: tokenId
        }));

        return new Promise((resolve, reject) => {
            let deletedCount = 0;
            let insertedCount = 0;

            const insertSql = `
                INSERT INTO expense_bills (
                    id,
                    ${BILL_COLUMNS.join(', ')}
                ) VALUES (
                    ?,
                    ${placeholders(BILL_COLUMNS.length)}
                )
            `;

            const rollback = (error) => {
                db.run('ROLLBACK', () => {
                    reject(error);
                });
            };

            const insertNext = (index) => {
                if (index >= normalizedBills.length) {
                    db.run('COMMIT', (commitError) => {
                        if (commitError) {
                            rollback(commitError);
                            return;
                        }

                        resolve({
                            deleted: deletedCount,
                            inserted: insertedCount,
                            count: insertedCount
                        });
                    });
                    return;
                }

                const params = buildInsertParams(normalizedBills[index]);
                db.run(insertSql, params, (insertError) => {
                    if (insertError) {
                        rollback(insertError);
                        return;
                    }

                    insertedCount += 1;
                    insertNext(index + 1);
                });
            };

            db.serialize(() => {
                db.get(
                    'SELECT COUNT(*) AS count FROM expense_bills WHERE source_token_id = ?',
                    [tokenId],
                    (countError, countRow) => {
                        if (countError) {
                            reject(countError);
                            return;
                        }

                        deletedCount = countRow?.count || 0;

                        db.run('BEGIN IMMEDIATE TRANSACTION', (beginError) => {
                            if (beginError) {
                                reject(beginError);
                                return;
                            }

                            db.run(
                                'DELETE FROM expense_bills WHERE source_token_id = ?',
                                [tokenId],
                                (deleteError) => {
                                    if (deleteError) {
                                        rollback(deleteError);
                                        return;
                                    }

                                    insertNext(0);
                                }
                            );
                        });
                    }
                );
            });
        });
    }

    static async findAll(options = {}) {
        const {
            page = 1,
            pageSize = 20
        } = options;

        const { whereSql, params } = buildWhereClause(options);
        const countResult = await get(
            `
                SELECT COUNT(*) AS total
                FROM expense_bills
                ${whereSql}
            `,
            params
        );

        const offset = (page - 1) * pageSize;
        const rows = await all(
            `
                SELECT *
                FROM expense_bills
                ${whereSql}
                ORDER BY transaction_time DESC, create_time DESC
                LIMIT ? OFFSET ?
            `,
            [...params, pageSize, offset]
        );

        return {
            rows,
            total: countResult?.total || 0
        };
    }

    static async getStatistics(period = '5h') {
        let cutoff = null;
        if (period === '5h') {
            cutoff = getRelativeTime(5, 0);
        } else if (period === '1d') {
            cutoff = getRelativeTime(24, 0);
        } else if (period === '1m') {
            cutoff = getRelativeTime(0, 30);
        }

        const whereSql = cutoff ? 'WHERE transaction_time >= ?' : '';
        const params = cutoff ? [cutoff] : [];

        const stats = await get(
            `
                SELECT
                    COUNT(*) AS callCount,
                    SUM(usage_count) AS totalTokens,
                    SUM(api_usage) AS apiUsageCount
                FROM expense_bills
                ${whereSql}
            `,
            params
        );

        const resourceStats = await all(
            `
                SELECT
                    token_resource_name,
                    SUM(usage_count) AS totalUsage,
                    COUNT(*) AS callCount
                FROM expense_bills
                ${whereSql}
                GROUP BY token_resource_name
                ORDER BY totalUsage DESC
            `,
            params
        );

        return {
            callCount5h: stats?.callCount || 0,
            totalTokens: stats?.totalTokens || 0,
            apiUsageCount: stats?.apiUsageCount || 0,
            resourceStats
        };
    }

    static async getProductList() {
        const rows = await all(
            `
                SELECT DISTINCT model_product_name
                FROM expense_bills
                WHERE model_product_name IS NOT NULL
                AND model_product_name != ''
                ORDER BY model_product_name
            `
        );

        return rows.map((row) => row.model_product_name);
    }

    static async getLatestTransactionTime() {
        const row = await get(
            `
                SELECT transaction_time
                FROM expense_bills
                WHERE transaction_time IS NOT NULL
                ORDER BY transaction_time DESC
                LIMIT 1
            `
        );

        return row ? row.transaction_time : null;
    }

    static async getLatestTransactionTimeByToken(tokenId) {
        const row = await get(
            `
                SELECT transaction_time
                FROM expense_bills
                WHERE source_token_id = ?
                AND transaction_time IS NOT NULL
                ORDER BY transaction_time DESC
                LIMIT 1
            `,
            [tokenId]
        );

        return row ? row.transaction_time : null;
    }

    static async getTotalCount(tokenIds = []) {
        const normalizedTokenIds = normalizeTokenIds(tokenIds);

        if (normalizedTokenIds.length === 0) {
            return getSingleValue('SELECT COUNT(*) AS count FROM expense_bills', [], 'count');
        }

        return getSingleValue(
            `
                SELECT COUNT(*) AS count
                FROM expense_bills
                WHERE source_token_id IN (${placeholders(normalizedTokenIds.length)})
            `,
            normalizedTokenIds,
            'count'
        );
    }

    static async getCurrentMembershipTier() {
        const row = await get(
            `
                SELECT token_resource_name
                FROM expense_bills
                WHERE token_resource_name IS NOT NULL
                ORDER BY transaction_time DESC
                LIMIT 1
            `
        );

        return row ? row.token_resource_name : 'GLM Coding Pro';
    }

    static async deleteAll() {
        const count = await this.getTotalCount();
        const result = await run('DELETE FROM expense_bills');
        return {
            count,
            changes: result.changes
        };
    }

    static async deleteByTokenIds(tokenIds = []) {
        const normalizedTokenIds = normalizeTokenIds(tokenIds);
        if (normalizedTokenIds.length === 0) {
            return this.deleteAll();
        }

        const count = await this.getTotalCount(normalizedTokenIds);
        const result = await run(
            `
                DELETE FROM expense_bills
                WHERE source_token_id IN (${placeholders(normalizedTokenIds.length)})
            `,
            normalizedTokenIds
        );

        return {
            count,
            changes: result.changes
        };
    }

    static async getRecentApiUsage(hours = 5) {
        return getSingleValue(
            `
                SELECT SUM(api_usage) AS total_usage
                FROM expense_bills
                WHERE transaction_time >= ?
            `,
            [getRelativeTime(hours, 0)],
            'total_usage'
        );
    }

    static async getApiUsageByTimeRange(startTime, endTime) {
        return getSingleValue(
            `
                SELECT SUM(api_usage) AS total_usage
                FROM expense_bills
                WHERE transaction_time >= ? AND transaction_time < ?
            `,
            [startTime, endTime],
            'total_usage'
        );
    }

    static async getRecentDeductUsage(hours = 5) {
        return getSingleValue(
            `
                SELECT SUM(deduct_usage) AS total_usage
                FROM expense_bills
                WHERE transaction_time >= ?
            `,
            [getRelativeTime(hours, 0)],
            'total_usage'
        );
    }

    static async getDeductUsageByTimeRange(startTime, endTime) {
        return getSingleValue(
            `
                SELECT SUM(deduct_usage) AS total_usage
                FROM expense_bills
                WHERE transaction_time >= ? AND transaction_time < ?
            `,
            [startTime, endTime],
            'total_usage'
        );
    }

    static async getRecentTotalCost(hours = 5) {
        return getSingleValue(
            `
                SELECT SUM(cost_price / 1000.0 * deduct_usage) AS total_cost
                FROM expense_bills
                WHERE transaction_time >= ?
            `,
            [getRelativeTime(hours, 0)],
            'total_cost'
        );
    }

    static async getTotalCostByTimeRange(startTime, endTime) {
        return getSingleValue(
            `
                SELECT SUM(cost_price / 1000.0 * deduct_usage) AS total_cost
                FROM expense_bills
                WHERE transaction_time >= ? AND transaction_time < ?
            `,
            [startTime, endTime],
            'total_cost'
        );
    }

    static async getDeductUsageHourlyGrowthRate() {
        const now = new Date();
        const currentHourStart = new Date(now);
        currentHourStart.setMinutes(0, 0, 0);
        const previousHourStart = new Date(currentHourStart.getTime() - 60 * 60 * 1000);

        const currentUsage = await this.getDeductUsageByTimeRange(
            formatLocalDateTime(currentHourStart),
            formatLocalDateTime(now)
        );
        const previousUsage = await this.getDeductUsageByTimeRange(
            formatLocalDateTime(previousHourStart),
            formatLocalDateTime(currentHourStart)
        );

        if (previousUsage > 0) {
            return Math.round((((currentUsage - previousUsage) / previousUsage) * 100) * 10) / 10;
        }

        return currentUsage > 0 ? 100 : 0;
    }

    static async getTotalCostHourlyGrowthRate() {
        const now = new Date();
        const currentHourStart = new Date(now);
        currentHourStart.setMinutes(0, 0, 0);
        const previousHourStart = new Date(currentHourStart.getTime() - 60 * 60 * 1000);

        const currentCost = await this.getTotalCostByTimeRange(
            formatLocalDateTime(currentHourStart),
            formatLocalDateTime(now)
        );
        const previousCost = await this.getTotalCostByTimeRange(
            formatLocalDateTime(previousHourStart),
            formatLocalDateTime(currentHourStart)
        );

        if (previousCost > 0) {
            return Math.round((((currentCost - previousCost) / previousCost) * 100) * 10) / 10;
        }

        return currentCost > 0 ? 100 : 0;
    }

    static async getHourlyUsage(hours = 5) {
        const now = new Date();
        const labels = [];
        const callCountData = Array.from({ length: hours }, () => 0);
        const tokenData = Array.from({ length: hours }, () => 0);

        for (let index = hours - 1; index >= 0; index -= 1) {
            const point = new Date(now.getTime() - index * 60 * 60 * 1000);
            point.setMinutes(0, 0, 0);
            labels.push(`${String(point.getMonth() + 1).padStart(2, '0')}-${String(point.getDate()).padStart(2, '0')} ${String(point.getHours()).padStart(2, '0')}:00`);
        }

        const start = new Date(now.getTime() - (hours - 1) * 60 * 60 * 1000);
        start.setMinutes(0, 0, 0);

        const rows = await all(
            `
                SELECT
                    DATE(transaction_time) AS date,
                    strftime('%H', transaction_time) AS hour,
                    SUM(api_usage) AS total_api_usage,
                    SUM(deduct_usage) AS total_token_usage
                FROM expense_bills
                WHERE transaction_time >= ? AND transaction_time <= ?
                GROUP BY DATE(transaction_time), strftime('%H', transaction_time)
                ORDER BY DATE(transaction_time), strftime('%H', transaction_time)
            `,
            [formatLocalDateTime(start), formatLocalDateTime(now)]
        );

        rows.forEach((row) => {
            const point = new Date(`${row.date}T${row.hour}:00:00`);
            const index = hours - 1 - Math.floor((now.getTime() - point.getTime()) / (60 * 60 * 1000));
            if (index >= 0 && index < hours) {
                callCountData[index] = Math.round(row.total_api_usage || 0);
                tokenData[index] = Math.round(row.total_token_usage || 0);
            }
        });

        return {
            labels,
            callCountData,
            tokenData
        };
    }

    static async getDailyUsage(days = 7) {
        const now = new Date();
        const labels = [];
        const callCountData = Array.from({ length: days }, () => 0);
        const tokenData = Array.from({ length: days }, () => 0);

        for (let index = days - 1; index >= 0; index -= 1) {
            const point = new Date(now.getTime() - index * 24 * 60 * 60 * 1000);
            point.setHours(0, 0, 0, 0);
            labels.push(`${String(point.getMonth() + 1).padStart(2, '0')}-${String(point.getDate()).padStart(2, '0')}`);
        }

        const start = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
        start.setHours(0, 0, 0, 0);

        const rows = await all(
            `
                SELECT
                    DATE(transaction_time) AS date,
                    SUM(api_usage) AS total_api_usage,
                    SUM(deduct_usage) AS total_token_usage
                FROM expense_bills
                WHERE transaction_time >= ? AND transaction_time <= ?
                GROUP BY DATE(transaction_time)
                ORDER BY DATE(transaction_time)
            `,
            [formatLocalDateTime(start), formatLocalDateTime(now)]
        );

        rows.forEach((row) => {
            const point = new Date(row.date);
            const index = days - 1 - Math.floor((now.getTime() - point.getTime()) / (24 * 60 * 60 * 1000));
            if (index >= 0 && index < days) {
                callCountData[index] = Math.round(row.total_api_usage || 0);
                tokenData[index] = Math.round(row.total_token_usage || 0);
            }
        });

        return {
            labels,
            callCountData,
            tokenData
        };
    }

    static async getHourlyGrowthRate() {
        const now = new Date();
        const currentHourStart = new Date(now);
        currentHourStart.setMinutes(0, 0, 0);
        const previousHourStart = new Date(currentHourStart.getTime() - 60 * 60 * 1000);

        const currentUsage = await this.getApiUsageByTimeRange(
            formatLocalDateTime(currentHourStart),
            formatLocalDateTime(now)
        );
        const previousUsage = await this.getApiUsageByTimeRange(
            formatLocalDateTime(previousHourStart),
            formatLocalDateTime(currentHourStart)
        );

        if (previousUsage > 0) {
            return Math.round((((currentUsage - previousUsage) / previousUsage) * 100) * 10) / 10;
        }

        return currentUsage > 0 ? 100 : 0;
    }

    static async getProductDistribution() {
        return this.getProductDistributionByHours(5);
    }

    static async getProductDistributionByTimeRange(startTime, endTime) {
        const rows = await all(
            `
                SELECT
                    model_product_name,
                    SUM(api_usage) AS total_usage
                FROM expense_bills
                WHERE transaction_time >= ? AND transaction_time < ?
                AND model_product_name IS NOT NULL
                AND model_product_name != ''
                GROUP BY model_product_name
                ORDER BY total_usage DESC
            `,
            [startTime, endTime]
        );

        return rows.map((row) => ({
            productName: row.model_product_name,
            totalUsage: Math.round(row.total_usage || 0)
        }));
    }

    static async getProductDistributionByHours(hours = 5) {
        return this.getProductDistributionByTimeRange(
            getRelativeTime(hours, 0),
            formatLocalDateTime(new Date())
        );
    }

    static async getTokenOverview() {
        return all(
            `
                SELECT
                    source_token_id AS tokenId,
                    COALESCE(source_token_name, '未命名 Key') AS tokenName,
                    COALESCE(source_token_owner, '') AS tokenOwner,
                    COUNT(*) AS billCount,
                    SUM(api_usage) AS apiUsageTotal,
                    SUM(deduct_usage) AS tokenUsageTotal,
                    SUM(cost_price / 1000.0 * deduct_usage) AS totalCostTotal,
                    SUM(CASE WHEN transaction_time >= datetime(CURRENT_TIMESTAMP, 'localtime', '-24 hours') THEN api_usage ELSE 0 END) AS apiUsage24h,
                    SUM(CASE WHEN transaction_time >= datetime(CURRENT_TIMESTAMP, 'localtime', '-24 hours') THEN deduct_usage ELSE 0 END) AS tokenUsage24h,
                    SUM(CASE WHEN transaction_time >= datetime(CURRENT_TIMESTAMP, 'localtime', '-24 hours') THEN cost_price / 1000.0 * deduct_usage ELSE 0 END) AS totalCost24h,
                    MAX(transaction_time) AS lastTransactionTime,
                    (
                        SELECT token_resource_name
                        FROM expense_bills AS latest
                        WHERE latest.source_token_id = expense_bills.source_token_id
                        AND latest.token_resource_name IS NOT NULL
                        ORDER BY latest.transaction_time DESC
                        LIMIT 1
                    ) AS latestTier
                FROM expense_bills
                WHERE source_token_id IS NOT NULL
                GROUP BY source_token_id, source_token_name, source_token_owner
                ORDER BY lastTransactionTime DESC
            `
        );
    }
}

module.exports = Bill;
