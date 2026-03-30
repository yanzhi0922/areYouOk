const apiService = require('./apiService');
const Bill = require('../database/models/Bill');
const Token = require('../database/models/Token');
const SyncHistory = require('../database/models/SyncHistory');
const { transformBillData, extractTransactionTime } = require('../utils/dataTransform');

class SyncService {
    constructor() {
        this.syncing = false;
        this.progress = {
            percentage: 0,
            current: 0,
            total: 0,
            stage: 'idle',
            currentTokenName: '',
            currentMonth: '',
            message: ''
        };
        this.syncResult = null;
    }

    validateMonth(month) {
        if (!month || !/^\d{4}-\d{2}$/.test(month)) {
            throw new Error('账单月份格式不正确，应为 YYYY-MM');
        }
    }

    generateMonthRange(startDate, endDate) {
        this.validateMonth(startDate);
        this.validateMonth(endDate);

        if (startDate > endDate) {
            throw new Error('开始日期不能晚于结束日期');
        }

        const months = [];
        const cursor = new Date(`${startDate}-01T00:00:00`);
        const end = new Date(`${endDate}-01T00:00:00`);

        while (cursor <= end) {
            months.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`);
            cursor.setMonth(cursor.getMonth() + 1);
        }

        return months;
    }

    async resolveTargetTokens(tokenIds = []) {
        const explicitIds = Array.isArray(tokenIds)
            ? tokenIds
            : String(tokenIds || '')
                .split(',')
                .map((value) => value.trim())
                .filter(Boolean);

        const tokens = explicitIds.length > 0
            ? await Token.getByIds(explicitIds)
            : await Token.getEnabled();

        if (!tokens || tokens.length === 0) {
            throw new Error('未找到可同步的 Key，请先在设置中添加并启用至少一个 Key');
        }

        return tokens;
    }

    buildBillingLabel(months) {
        if (months.length === 1) {
            return months[0];
        }

        return `${months[0]}至${months[months.length - 1]}`;
    }

    resetRuntimeState() {
        this.progress = {
            percentage: 0,
            current: 0,
            total: 0,
            stage: 'idle',
            currentTokenName: '',
            currentMonth: '',
            message: ''
        };
        this.syncResult = null;
    }

    beginSync() {
        if (this.syncing) {
            throw new Error('数据同步正在进行中，请稍后再试');
        }

        this.syncing = true;
        this.resetRuntimeState();
    }

    updateProgress(stage, updates = {}) {
        this.progress = {
            ...this.progress,
            stage,
            ...updates
        };
    }

    decorateBillForToken(billData, token) {
        return {
            ...billData,
            source_token_id: token.id,
            source_token_name: token.name || `Key ${token.id}`,
            source_token_owner: token.owner || ''
        };
    }

    deduplicateBills(bills = []) {
        const seen = new Map();
        bills.forEach((bill, index) => {
            const key = bill.billing_no || `${bill.transaction_time || 'unknown'}-${index}`;
            seen.set(key, bill);
        });
        return Array.from(seen.values());
    }

    async fetchBillsForTokenAndMonths(token, months, tokenIndex, tokenTotal) {
        const bills = [];
        const totalSteps = tokenTotal * months.length;

        for (let monthIndex = 0; monthIndex < months.length; monthIndex += 1) {
            const month = months[monthIndex];
            const stepIndex = tokenIndex * months.length + monthIndex;

            this.updateProgress('fetching', {
                percentage: Math.min(60, Math.floor((stepIndex / Math.max(totalSteps, 1)) * 60)),
                current: monthIndex + 1,
                total: months.length,
                currentTokenName: token.name,
                currentMonth: month,
                message: `正在拉取 ${token.name} 的 ${month} 账单`
            });

            const monthBills = await apiService.fetchAllBills(token, month, 100, (current, total) => {
                this.updateProgress('fetching', {
                    current: current,
                    total: total || current,
                    currentTokenName: token.name,
                    currentMonth: month,
                    message: `正在拉取 ${token.name} 的 ${month} 账单 (${current}/${total || current})`
                });
            });

            bills.push(...monthBills);
        }

        return bills;
    }

    async saveIncrementalBills(token, transformedBills, billingLabel) {
        let synced = 0;
        let failed = 0;
        const errors = [];

        for (let index = 0; index < transformedBills.length; index += 1) {
            const bill = transformedBills[index];
            try {
                await Bill.create(bill);
                synced += 1;
            } catch (error) {
                failed += 1;
                errors.push(`账单 ${bill.billing_no || 'unknown'} 同步失败: ${error.message}`);
            }
        }

        await Token.touchLastSync(token.id);
        await this.saveSyncHistory({
            sync_type: 'incremental',
            billing_month: billingLabel,
            token_id: token.id,
            token_name: token.name,
            token_owner: token.owner || '',
            status: failed > 0 ? '部分成功' : '成功',
            synced_count: synced,
            failed_count: failed,
            total_count: transformedBills.length,
            message: transformedBills.length === 0 ? '没有新的数据需要同步' : '增量数据同步完成',
            duration: 0
        });

        return {
            synced,
            failed,
            errors
        };
    }

    async saveSyncHistory(historyData) {
        try {
            await SyncHistory.create(historyData);
        } catch (error) {
            console.error('保存同步历史记录失败:', error.message);
        }
    }

    async handleFullSyncForToken(token, months, tokenIndex, tokenTotal) {
        const tokenStart = Date.now();
        const billingLabel = this.buildBillingLabel(months);

        try {
            const apiBills = await this.fetchBillsForTokenAndMonths(token, months, tokenIndex, tokenTotal);
            const transformedBills = this.deduplicateBills(
                apiBills.map((bill) => this.decorateBillForToken(transformBillData(bill), token))
            );

            this.updateProgress('saving', {
                percentage: 60 + Math.floor(((tokenIndex + 1) / tokenTotal) * 35),
                current: tokenIndex + 1,
                total: tokenTotal,
                currentTokenName: token.name,
                currentMonth: billingLabel,
                message: `正在写入 ${token.name} 的账单数据`
            });

            const replaceResult = await Bill.replaceForToken(token.id, transformedBills);
            await Token.touchLastSync(token.id);

            const duration = Math.floor((Date.now() - tokenStart) / 1000);
            await this.saveSyncHistory({
                sync_type: 'full',
                billing_month: billingLabel,
                token_id: token.id,
                token_name: token.name,
                token_owner: token.owner || '',
                status: '成功',
                synced_count: replaceResult.inserted,
                failed_count: 0,
                total_count: apiBills.length,
                message: transformedBills.length === 0 ? '官方账单为空，已清空该 Key 本地账单' : '全量数据同步完成',
                duration
            });

            return {
                success: true,
                tokenId: token.id,
                tokenName: token.name,
                total: apiBills.length,
                synced: replaceResult.inserted,
                failed: 0,
                duration
            };
        } catch (error) {
            const duration = Math.floor((Date.now() - tokenStart) / 1000);
            await this.saveSyncHistory({
                sync_type: 'full',
                billing_month: billingLabel,
                token_id: token.id,
                token_name: token.name,
                token_owner: token.owner || '',
                status: '失败',
                synced_count: 0,
                failed_count: 0,
                total_count: 0,
                message: error.message,
                duration
            });

            return {
                success: false,
                tokenId: token.id,
                tokenName: token.name,
                total: 0,
                synced: 0,
                failed: 0,
                duration,
                error: error.message
            };
        }
    }

    async runFullSync(months, tokenIds = []) {
        const startTime = Date.now();
        const tokens = await this.resolveTargetTokens(tokenIds);
        const summaries = [];
        const errors = [];

        for (let index = 0; index < tokens.length; index += 1) {
            const summary = await this.handleFullSyncForToken(tokens[index], months, index, tokens.length);
            summaries.push(summary);

            if (!summary.success && summary.error) {
                errors.push(`${summary.tokenName}: ${summary.error}`);
            }
        }

        const result = {
            success: errors.length === 0,
            billingMonth: this.buildBillingLabel(months),
            targetTokenCount: tokens.length,
            synced: summaries.reduce((sum, item) => sum + (item.synced || 0), 0),
            failedTokens: summaries.filter((item) => !item.success).length,
            summaries,
            duration: Date.now() - startTime,
            errors
        };

        this.syncResult = result;
        this.updateProgress(result.success ? 'completed' : 'failed', {
            percentage: 100,
            current: tokens.length,
            total: tokens.length,
            currentTokenName: '',
            currentMonth: this.buildBillingLabel(months),
            message: result.success
                ? `已完成 ${tokens.length} 个 Key 的全量同步`
                : `全量同步完成，但有 ${result.failedTokens} 个 Key 失败`
        });

        return result;
    }

    async startSync(billingMonth, tokenIds = []) {
        this.validateMonth(billingMonth);
        this.beginSync();

        this.runFullSync([billingMonth], tokenIds)
            .catch((error) => {
                this.syncResult = {
                    success: false,
                    message: error.message
                };
                this.updateProgress('failed', {
                    percentage: 100,
                    message: error.message
                });
            })
            .finally(() => {
                this.syncing = false;
            });

        return {
            success: true,
            message: '全量同步已开始，请通过进度接口查看状态'
        };
    }

    async startSyncByRange(startDate, endDate, tokenIds = []) {
        const months = this.generateMonthRange(startDate, endDate);
        this.beginSync();

        this.runFullSync(months, tokenIds)
            .catch((error) => {
                this.syncResult = {
                    success: false,
                    message: error.message
                };
                this.updateProgress('failed', {
                    percentage: 100,
                    message: error.message
                });
            })
            .finally(() => {
                this.syncing = false;
            });

        return {
            success: true,
            message: '区间全量同步已开始，请通过进度接口查看状态'
        };
    }

    async incrementalSync(billingMonth, tokenIds = []) {
        if (this.syncing) {
            throw new Error('数据同步正在进行中，请稍后再试');
        }

        this.validateMonth(billingMonth);
        this.syncing = true;

        try {
            const tokens = await this.resolveTargetTokens(tokenIds);
            const summaries = [];
            const errors = [];

            for (const token of tokens) {
                const tokenStart = Date.now();

                try {
                    const latestTransactionTime = await Bill.getLatestTransactionTimeByToken(token.id);
                    let apiBills = [];
                    let apiCalls = 0;
                    let skipped = 0;

                    if (!latestTransactionTime) {
                        apiBills = await apiService.fetchAllBills(token, billingMonth, 100);
                    } else {
                        let pageNum = 1;
                        const pageSize = apiService.defaultPageSize;
                        let shouldStop = false;

                        while (!shouldStop) {
                            const response = await apiService.fetchBills(token, billingMonth, pageNum, pageSize);
                            apiCalls += 1;

                            const rows = response.rows || [];
                            if (rows.length === 0) {
                                break;
                            }

                            for (const bill of rows) {
                                const parsedTime = extractTransactionTime(bill);
                                if (!parsedTime) {
                                    skipped += 1;
                                    continue;
                                }

                                if (parsedTime <= latestTransactionTime) {
                                    shouldStop = true;
                                    skipped += 1;
                                    continue;
                                }

                                apiBills.push(bill);
                            }

                            if (shouldStop || rows.length < pageSize) {
                                break;
                            }

                            pageNum += 1;
                        }
                    }

                    const transformedBills = this.deduplicateBills(
                        apiBills.map((bill) => this.decorateBillForToken(transformBillData(bill), token))
                    );

                    const saveResult = await this.saveIncrementalBills(token, transformedBills, billingMonth);
                    const duration = Date.now() - tokenStart;

                    summaries.push({
                        success: true,
                        tokenId: token.id,
                        tokenName: token.name,
                        total: apiBills.length,
                        synced: saveResult.synced,
                        failed: saveResult.failed,
                        skipped,
                        apiCalls,
                        duration,
                        errors: saveResult.errors
                    });
                } catch (error) {
                    const duration = Math.floor((Date.now() - tokenStart) / 1000);
                    await this.saveSyncHistory({
                        sync_type: 'incremental',
                        billing_month: billingMonth,
                        token_id: token.id,
                        token_name: token.name,
                        token_owner: token.owner || '',
                        status: '失败',
                        synced_count: 0,
                        failed_count: 0,
                        total_count: 0,
                        message: error.message,
                        duration
                    });

                    summaries.push({
                        success: false,
                        tokenId: token.id,
                        tokenName: token.name,
                        total: 0,
                        synced: 0,
                        failed: 0,
                        duration,
                        error: error.message
                    });
                    errors.push(`${token.name}: ${error.message}`);
                }
            }

            return {
                success: errors.length === 0,
                billingMonth,
                targetTokenCount: tokens.length,
                synced: summaries.reduce((sum, item) => sum + (item.synced || 0), 0),
                failedTokens: summaries.filter((item) => !item.success).length,
                summaries,
                errors
            };
        } finally {
            this.syncing = false;
        }
    }

    isSyncing() {
        return this.syncing;
    }

    getProgress() {
        return {
            syncing: this.syncing,
            progress: this.progress,
            result: this.syncResult
        };
    }
}

module.exports = new SyncService();
