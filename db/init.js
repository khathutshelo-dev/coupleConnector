const fs = require('fs');
const path = require('path');
const pool = require('./pool');

async function init() {
  try {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    console.log('⏳ Running schema against your Neon database...');
    await pool.query(schema);
    console.log('✅ Database schema created successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Failed to initialize database:', err.message);
    process.exit(1);
  }
}

init();
