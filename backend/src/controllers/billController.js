const syncService = require('../services/syncService');
const Bill = require('../database/models/Bill');
const SyncHistory = require('../database/models/SyncHistory');
const MembershipTierLimit = require('../database/models/MembershipTierLimit');
const Token = require('../database/models/Token');

function normalizeTokenIds(rawValue) {
    if (!rawValue) {
        return [];
    }

    const values = Array.isArray(rawValue)
        ? rawValue
        : String(rawValue)
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean);

    return values
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value > 0);
}

class BillController {
    async syncBills(req, res) {
        try {
            const {
                billingMonth,
                type = 'full',
                startDate,
                endDate,
                tokenIds
            } = req.body;

            const normalizedTokenIds = normalizeTokenIds(tokenIds);

            if (syncService.isSyncing()) {
                return res.status(409).json({
                    success: false,
                    message: '数据同步正在进行中，请稍后再试'
                });
            }

            if (type === 'full') {
                if (startDate && endDate) {
                    const result = await syncService.startSyncByRange(startDate, endDate, normalizedTokenIds);
                    return res.json(result);
                }

                if (!billingMonth) {
                    return res.status(400).json({
                        success: false,
                        message: '全量同步需要提供 billingMonth 或 startDate + endDate'
                    });
                }

                const result = await syncService.startSync(billingMonth, normalizedTokenIds);
                return res.json(result);
            }

            if (!billingMonth) {
                return res.status(400).json({
                    success: false,
                    message: '增量同步需要提供 billingMonth'
                });
            }

            const result = await syncService.incrementalSync(billingMonth, normalizedTokenIds);
            return res.json({
                success: result.success,
                message: result.success ? '增量数据同步完成' : '增量同步部分失败',
                data: result
            });
        } catch (error) {
            console.error('同步账单数据失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '同步失败'
            });
        }
    }

    async getBills(req, res) {
        try {
            const {
                page = 1,
                pageSize = 20,
                startDate,
                endDate,
                productName,
                productNames,
                tokenIds
            } = req.query;

            const normalizedProductNames = Array.isArray(productNames)
                ? productNames
                : productNames
                    ? String(productNames).split(',').map((value) => value.trim()).filter(Boolean)
                    : [];

            const result = await Bill.findAll({
                page: parseInt(page, 10),
                pageSize: parseInt(pageSize, 10),
                startDate,
                endDate,
                productName,
                productNames: normalizedProductNames,
                tokenIds: normalizeTokenIds(tokenIds)
            });

            return res.json({
                success: true,
                message: '获取成功',
                data: result
            });
        } catch (error) {
            console.error('获取账单列表失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getStats(req, res) {
        try {
            const { period = '5h' } = req.query;
            const stats = await Bill.getStatistics(period);
            return res.json({
                success: true,
                message: '获取成功',
                data: stats
            });
        } catch (error) {
            console.error('获取统计信息失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getSyncStatus(req, res) {
        try {
            const isSyncing = syncService.isSyncing();
            const progress = syncService.getProgress();
            return res.json({
                success: true,
                data: {
                    syncing: isSyncing,
                    ...progress
                }
            });
        } catch (error) {
            console.error('获取同步状态失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getProducts(req, res) {
        try {
            const products = await Bill.getProductList();
            return res.json({
                success: true,
                message: '获取成功',
                data: products
            });
        } catch (error) {
            console.error('获取产品列表失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async saveSyncHistory(req, res) {
        try {
            const history = await SyncHistory.create(req.body);
            return res.json({
                success: true,
                message: '保存成功',
                data: history
            });
        } catch (error) {
            console.error('保存同步历史记录失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '保存失败'
            });
        }
    }

    async getSyncHistory(req, res) {
        try {
            const {
                sync_type,
                limit = 10,
                offset = 0,
                tokenIds
            } = req.query;

            if (sync_type && ['incremental', 'full'].includes(sync_type)) {
                const result = await SyncHistory.findByTypePaginated(
                    sync_type,
                    parseInt(limit, 10),
                    parseInt(offset, 10),
                    normalizeTokenIds(tokenIds)
                );

                return res.json({
                    success: true,
                    message: '获取成功',
                    data: result.data,
                    total: result.total
                });
            }

            const result = await SyncHistory.findAll(parseInt(limit, 10));
            return res.json({
                success: true,
                message: '获取成功',
                data: result
            });
        } catch (error) {
            console.error('获取同步历史记录失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getTotalCount(req, res) {
        try {
            const count = await Bill.getTotalCount(normalizeTokenIds(req.query.tokenIds));
            return res.json({
                success: true,
                message: '获取成功',
                data: {
                    total: count,
                    hasData: count > 0
                }
            });
        } catch (error) {
            console.error('获取记录总数失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getCurrentMembershipTier(req, res) {
        try {
            const membershipTier = await Bill.getCurrentMembershipTier();
            return res.json({
                success: true,
                message: '获取成功',
                data: {
                    membershipTier
                }
            });
        } catch (error) {
            console.error('获取当前会员等级失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getApiUsageProgress(req, res) {
        try {
            const membershipTier = await Bill.getCurrentMembershipTier();
            const tierLimit = await MembershipTierLimit.getLimitByTokenResourceName(membershipTier);
            const used = await Bill.getRecentApiUsage(5);
            const growthRate = await Bill.getHourlyGrowthRate();
            const limit = tierLimit.call_limit;
            const percentage = Math.min(Math.round((used / limit) * 100), 100);

            return res.json({
                success: true,
                message: '获取成功',
                data: {
                    membershipTier,
                    used,
                    limit,
                    percentage,
                    remaining: Math.max(limit - used, 0),
                    periodHours: tierLimit.period_hours,
                    growthRate
                }
            });
        } catch (error) {
            console.error('获取API使用进度失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getTokenUsageProgress(req, res) {
        try {
            const used = await Bill.getRecentDeductUsage(5);
            const growthRate = await Bill.getDeductUsageHourlyGrowthRate();
            return res.json({
                success: true,
                message: '获取成功',
                data: {
                    used,
                    growthRate
                }
            });
        } catch (error) {
            console.error('获取Token使用量统计失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getTotalCostProgress(req, res) {
        try {
            const used = await Bill.getRecentTotalCost(5);
            const growthRate = await Bill.getTotalCostHourlyGrowthRate();
            return res.json({
                success: true,
                message: '获取成功',
                data: {
                    used,
                    growthRate
                }
            });
        } catch (error) {
            console.error('获取累计花费金额统计失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getHourlyUsage(req, res) {
        try {
            const { hours = 5 } = req.query;
            const data = await Bill.getHourlyUsage(parseInt(hours, 10));
            return res.json({
                success: true,
                message: '获取成功',
                data
            });
        } catch (error) {
            console.error('获取每小时使用量失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getDailyUsage(req, res) {
        try {
            const { days = 7 } = req.query;
            const data = await Bill.getDailyUsage(parseInt(days, 10));
            return res.json({
                success: true,
                message: '获取成功',
                data
            });
        } catch (error) {
            console.error('获取每天使用量失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getProductDistribution(req, res) {
        try {
            const { hours = 5 } = req.query;
            const data = await Bill.getProductDistributionByHours(parseInt(hours, 10));
            return res.json({
                success: true,
                message: '获取成功',
                data
            });
        } catch (error) {
            console.error('获取产品分布统计失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    async getDayApiUsage(req, res) {
        try {
            const used = await Bill.getRecentApiUsage(24);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1天API使用量失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getDayTokenUsage(req, res) {
        try {
            const used = await Bill.getRecentDeductUsage(24);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1天Token使用量失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getDayTotalCost(req, res) {
        try {
            const used = await Bill.getRecentTotalCost(24);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1天累计花费金额失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getWeekApiUsage(req, res) {
        try {
            const used = await Bill.getRecentApiUsage(168);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1周API使用量失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getWeekTokenUsage(req, res) {
        try {
            const used = await Bill.getRecentDeductUsage(168);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1周Token使用量失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getWeekTotalCost(req, res) {
        try {
            const used = await Bill.getRecentTotalCost(168);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1周累计花费金额失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getMonthApiUsage(req, res) {
        try {
            const used = await Bill.getRecentApiUsage(720);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1月API使用量失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getMonthTokenUsage(req, res) {
        try {
            const used = await Bill.getRecentDeductUsage(720);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1月Token使用量失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getMonthTotalCost(req, res) {
        try {
            const used = await Bill.getRecentTotalCost(720);
            return res.json({ success: true, message: '获取成功', data: { used } });
        } catch (error) {
            console.error('获取近1月累计花费金额失败:', error);
            return res.status(500).json({ success: false, message: error.message || '获取失败' });
        }
    }

    async getTokenOverview(req, res) {
        try {
            const [tokens, usageRows] = await Promise.all([
                Token.list(true),
                Bill.getTokenOverview()
            ]);

            const usageMap = new Map(usageRows.map((row) => [row.tokenId, row]));
            const data = tokens.map((token) => {
                const usage = usageMap.get(token.id) || {};
                return {
                    id: token.id,
                    name: token.name,
                    owner: token.owner || '',
                    enabled: Boolean(token.enabled),
                    lastSyncAt: token.last_sync_at,
                    lastValidatedAt: token.last_validated_at,
                    billCount: usage.billCount || 0,
                    apiUsageTotal: usage.apiUsageTotal || 0,
                    tokenUsageTotal: usage.tokenUsageTotal || 0,
                    totalCostTotal: usage.totalCostTotal || 0,
                    apiUsage24h: usage.apiUsage24h || 0,
                    tokenUsage24h: usage.tokenUsage24h || 0,
                    totalCost24h: usage.totalCost24h || 0,
                    lastTransactionTime: usage.lastTransactionTime || null,
                    latestTier: usage.latestTier || null
                };
            });

            return res.json({
                success: true,
                data
            });
        } catch (error) {
            console.error('获取 Key 概览失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }
}

module.exports = new BillController();
