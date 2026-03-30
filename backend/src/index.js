const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');

dotenv.config();

const db = require('./database/connection');
const { runMigrations } = require('./database/migrate');
const billRoutes = require('./routes/billRoutes');
const tokenRoutes = require('./routes/tokenRoutes');
const autoSyncRoutes = require('./routes/autoSyncRoutes');
const autoSyncService = require('./services/autoSyncService');

const app = express();
const PORT = process.env.PORT || 7965;
const HOST = process.env.HOST || '127.0.0.1';
const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000,http://localhost:3008,http://127.0.0.1:3008')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
);

app.disable('x-powered-by');
app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
            callback(null, true);
            return;
        }

        callback(new Error('CORS origin not allowed'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/health', (req, res) => {
    res.json({
        status: 'ok'
    });
});

app.use('/api/bills', billRoutes);
app.use('/api/tokens', tokenRoutes);
app.use('/api/auto-sync', autoSyncRoutes);

app.get('/', (req, res) => {
    res.json({
        message: '智谱 AI GLM Coding Plan 账单统计 API',
        version: '2.0.0',
        mode: 'local-only',
        endpoints: {
            health: 'GET /health',
            bills: 'GET /api/bills',
            sync: 'POST /api/bills/sync',
            tokenOverview: 'GET /api/bills/token-overview',
            tokens: 'GET /api/tokens'
        }
    });
});

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'API 路径不存在'
    });
});

app.use((err, req, res, next) => {
    console.error('服务器错误:', err);
    res.status(500).json({
        success: false,
        message: '服务器内部错误',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

let server = null;

async function initializeDatabase() {
    const schemaPath = path.join(__dirname, 'database', 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');

    await new Promise((resolve, reject) => {
        db.exec(schema, (error) => {
            if (error) {
                reject(error);
                return;
            }
            resolve();
        });
    });

    await runMigrations();
}

async function startServer() {
    await initializeDatabase();

    server = app.listen(PORT, HOST, () => {
        console.log('=================================');
        console.log('  智谱 AI GLM Coding Plan 账单统计 API');
        console.log(`  主机: ${HOST}`);
        console.log(`  端口: ${PORT}`);
        console.log(`  环境: ${process.env.NODE_ENV || 'development'}`);
        console.log('=================================');

        autoSyncService.start();
    });
}

function shutdown() {
    autoSyncService.stop();

    if (!server) {
        process.exit(0);
        return;
    }

    server.close(() => {
        db.close(() => {
            process.exit(0);
        });
    });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

startServer().catch((error) => {
    console.error('服务启动失败:', error);
    process.exit(1);
});
