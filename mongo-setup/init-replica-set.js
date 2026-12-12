const { MongoClient } = require("mongodb");

const URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/?directConnection=true";
const DB_NAME = process.env.MONGO_DB || "bench_changestream_r19";
const COL_NAME = process.env.MONGO_COL || "items";
const SEED_COUNT = Number(process.env.SEED_COUNT || 5000);

async function init() {
  const client = new MongoClient(URI);
  try {
    await client.connect();
    const admin = client.db("admin");
    try {
      await admin.command({
        replSetInitiate: {
          _id: "rs0",
          members: [{ _id: 0, host: "127.0.0.1:27017" }],
        },
      });
      console.log("Replica set rs0 initialized.");
    } catch (err) {
      if (!err.message.includes("already initialized")) {
        throw err;
      }
      console.log("Replica set rs0 already initialized.");
    }

    const db = client.db(DB_NAME);
    const col = db.collection(COL_NAME);
    const existing = await col.countDocuments();
    if (existing === 0) {
      const batch = [];
      for (let i = 0; i < SEED_COUNT; i++) {
        batch.push({
          docKey: `item-${i}`,
          tenantId: `tenant-${i % 10}`,
          version: 1,
          stock: 100 + (i % 50),
          status: "ACTIVE",
          updatedAt: new Date(),
        });
      }
      await col.insertMany(batch, { ordered: false });
      await col.createIndex({ docKey: 1 }, { unique: true });
      await col.createIndex({ tenantId: 1, updatedAt: -1 });
      console.log(`Seeded ${SEED_COUNT} documents into ${DB_NAME}.${COL_NAME}.`);
    } else {
      console.log(`Collection already has ${existing} documents.`);
    }
  } finally {
    await client.close();
  }
}

init().catch((err) => {
  console.error("Initialization error:", err);
  process.exit(1);
});
