const axios = require('axios');

class ApiService {
    constructor() {
        this.apiUrl = process.env.BIGMODEL_API_URL || 'https://bigmodel.cn/api/finance/expenseBill/expenseBillList';
        this.maxRetries = 3;
        this.retryDelay = 1000;
        this.defaultPageSize = 100;
        this.minDelay = 500;
        this.maxDelay = 2000;
    }

    async fetchBills(tokenRecord, billingMonth, pageNum = 1, pageSize = 20, retryCount = 0) {
        if (!tokenRecord || !tokenRecord.token) {
            throw new Error('目标 Key 未配置有效 token');
        }

        try {
            const response = await axios.get(this.apiUrl, {
                params: {
                    billingMonth,
                    pageNum,
                    pageSize
                },
                headers: {
                    Authorization: `Bearer ${tokenRecord.token}`,
                    'Content-Type': 'application/json'
                },
                timeout: 120000
            });

            if (response.data?.code !== 200) {
                throw new Error(response.data?.msg || '官方接口返回异常');
            }

            return response.data;
        } catch (error) {
            if (retryCount < this.maxRetries && this.isRetryableError(error)) {
                await this.delay(this.retryDelay);
                return this.fetchBills(tokenRecord, billingMonth, pageNum, pageSize, retryCount + 1);
            }

            throw new Error(`[${tokenRecord.name || `Key ${tokenRecord.id}`}] ${error.message}`);
        }
    }

    async fetchAllBills(tokenRecord, billingMonth, pageSize = this.defaultPageSize, onProgress = null) {
        const allBills = [];
        let pageNum = 1;
        let totalPages = null;

        while (true) {
            const data = await this.fetchBills(tokenRecord, billingMonth, pageNum, pageSize);
            const rows = data.rows || [];

            if (rows.length === 0) {
                if (onProgress && totalPages !== null) {
                    onProgress(allBills.length, data.total || allBills.length);
                }
                break;
            }

            allBills.push(...rows);

            if (totalPages === null) {
                totalPages = Math.ceil((data.total || rows.length) / pageSize);
            }

            if (onProgress) {
                onProgress(allBills.length, data.total || allBills.length);
            }

            if (pageNum >= totalPages) {
                break;
            }

            pageNum += 1;
            await this.delay(this.getRandomDelay());
        }

        return allBills;
    }

    isRetryableError(error) {
        return Boolean(
            error?.code === 'ECONNRESET' ||
            error?.code === 'ETIMEDOUT' ||
            error?.code === 'ECONNREFUSED' ||
            error?.code === 'ENOTFOUND' ||
            (error?.response && error.response.status >= 500)
        );
    }

    delay(ms) {
        return new Promise((resolve) => {
            setTimeout(resolve, ms);
        });
    }

    getRandomDelay() {
        const range = this.maxDelay - this.minDelay;
        return Math.floor(Math.random() * range) + this.minDelay;
    }
}

module.exports = new ApiService();
