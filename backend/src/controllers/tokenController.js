const Token = require('../database/models/Token');
const { verifyToken } = require('../middleware/auth');

function maskToken(token) {
    if (!token) {
        return '';
    }

    if (token.length <= 10) {
        return '已配置';
    }

    return `${token.slice(0, 6)}***${token.slice(-4)}`;
}

function serializeToken(token) {
    return {
        id: token.id,
        name: token.name,
        owner: token.owner || '',
        notes: token.notes || '',
        provider: token.provider || 'zhipu',
        enabled: Boolean(token.enabled),
        maskedToken: maskToken(token.token),
        lastValidatedAt: token.last_validated_at,
        lastSyncAt: token.last_sync_at,
        createdAt: token.created_at,
        updatedAt: token.updated_at
    };
}

function normalizePayload(body = {}) {
    return {
        token: String(body.token || '').trim(),
        name: String(body.name || '').trim(),
        owner: String(body.owner || '').trim(),
        notes: String(body.notes || '').trim(),
        enabled: body.enabled !== false
    };
}

class TokenController {
    static async verifyToken(req, res) {
        try {
            const token = String(req.body?.token || '').trim();
            if (!token) {
                return res.status(400).json({
                    success: false,
                    message: 'Token 不能为空'
                });
            }

            const isValid = await verifyToken(token);
            if (!isValid) {
                return res.status(401).json({
                    success: false,
                    message: 'Token 无效或已过期'
                });
            }

            if (req.body?.id) {
                await Token.touchValidated(req.body.id);
            }

            return res.json({
                success: true,
                message: 'Token 验证成功'
            });
        } catch (error) {
            console.error('验证 Token 失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '验证失败'
            });
        }
    }

    static async listTokens(req, res) {
        try {
            const tokens = await Token.list(true);
            const status = await Token.getStatus();

            res.json({
                success: true,
                data: tokens.map(serializeToken),
                summary: {
                    totalCount: status.totalCount,
                    enabledCount: status.enabledCount,
                    configured: status.configured
                }
            });
        } catch (error) {
            console.error('获取 Token 列表失败:', error);
            res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    static async createToken(req, res) {
        try {
            const payload = normalizePayload(req.body);
            if (!payload.token) {
                return res.status(400).json({
                    success: false,
                    message: 'Token 不能为空'
                });
            }

            if (!payload.name) {
                return res.status(400).json({
                    success: false,
                    message: '请填写 Key 名称'
                });
            }

            const token = await Token.create(payload);
            res.json({
                success: true,
                message: 'Key 创建成功',
                data: serializeToken(token)
            });
        } catch (error) {
            console.error('创建 Token 失败:', error);
            res.status(500).json({
                success: false,
                message: error.message || '创建失败'
            });
        }
    }

    static async updateToken(req, res) {
        try {
            const tokenId = Number(req.params.id);
            if (!Number.isInteger(tokenId) || tokenId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: '无效的 Token ID'
                });
            }

            const existing = await Token.getById(tokenId);
            if (!existing) {
                return res.status(404).json({
                    success: false,
                    message: '目标 Key 不存在'
                });
            }

            const payload = normalizePayload(req.body);
            const updates = {
                name: payload.name || existing.name,
                owner: payload.owner,
                notes: payload.notes,
                enabled: req.body?.enabled !== undefined ? payload.enabled : Boolean(existing.enabled)
            };

            if (payload.token) {
                updates.token = payload.token;
            }

            const token = await Token.update(tokenId, updates);
            res.json({
                success: true,
                message: 'Key 更新成功',
                data: serializeToken(token)
            });
        } catch (error) {
            console.error('更新 Token 失败:', error);
            res.status(500).json({
                success: false,
                message: error.message || '更新失败'
            });
        }
    }

    static async deleteToken(req, res) {
        try {
            const tokenId = Number(req.params.id);
            if (!Number.isInteger(tokenId) || tokenId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: '无效的 Token ID'
                });
            }

            const existing = await Token.getById(tokenId);
            if (!existing) {
                return res.status(404).json({
                    success: false,
                    message: '目标 Key 不存在'
                });
            }

            await Token.deleteById(tokenId);
            res.json({
                success: true,
                message: 'Key 删除成功'
            });
        } catch (error) {
            console.error('删除 Token 失败:', error);
            res.status(500).json({
                success: false,
                message: error.message || '删除失败'
            });
        }
    }

    static async saveToken(req, res) {
        try {
            const payload = normalizePayload(req.body);
            if (!payload.token) {
                return res.status(400).json({
                    success: false,
                    message: 'Token 不能为空'
                });
            }

            const token = await Token.saveLegacy(payload);
            res.json({
                success: true,
                message: 'Token 保存成功',
                data: serializeToken(token)
            });
        } catch (error) {
            console.error('保存 Token 失败:', error);
            res.status(500).json({
                success: false,
                message: error.message || '保存失败'
            });
        }
    }

    static async getToken(req, res) {
        try {
            const status = await Token.getStatus();
            const tokens = await Token.list(true);

            res.json({
                success: true,
                data: {
                    configured: status.configured,
                    totalCount: status.totalCount,
                    enabledCount: status.enabledCount,
                    maskedToken: status.latestToken ? maskToken(status.latestToken.token) : '',
                    provider: status.latestToken?.provider || 'zhipu',
                    createdAt: status.latestToken?.created_at || null,
                    updatedAt: status.latestToken?.updated_at || null,
                    items: tokens.map(serializeToken)
                }
            });
        } catch (error) {
            console.error('获取 Token 状态失败:', error);
            res.status(500).json({
                success: false,
                message: error.message || '获取失败'
            });
        }
    }

    static async deleteAllTokens(req, res) {
        try {
            await Token.deleteAll();
            res.json({
                success: true,
                message: '所有 Key 已删除'
            });
        } catch (error) {
            console.error('删除所有 Token 失败:', error);
            res.status(500).json({
                success: false,
                message: error.message || '删除失败'
            });
        }
    }
}

module.exports = TokenController;
