const fs = require('fs');
const path = require('path');
const db = require('./connection');
const { runMigrations } = require('./migrate');

const schemaPath = path.join(__dirname, 'schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf8');

db.serialize(() => {
    db.exec(schema, async (schemaError) => {
        if (schemaError) {
            console.error('数据库初始化失败:', schemaError.message);
            process.exit(1);
            return;
        }

        try {
            await runMigrations();
            console.log('数据库初始化完成');
            db.close((closeError) => {
                if (closeError) {
                    console.error('关闭数据库连接失败:', closeError.message);
                    process.exit(1);
                    return;
                }

                process.exit(0);
            });
        } catch (migrationError) {
            console.error('数据库迁移失败:', migrationError.message);
            process.exit(1);
        }
    });
});
