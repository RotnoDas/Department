import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "department_db";

const options = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 15000,
  connectTimeoutMS: 15000,
  socketTimeoutMS: 45000,
  maxIdleTimeMS: 60000,
};

function resetClientState(instance) {
  if (!instance || global._mongoClient === instance) {
    global._mongoClient = null;
    global._mongoClientPromise = null;
  }
}

function isClientUnusable(instance) {
  return Boolean(
    !instance ||
      instance.s?.hasBeenClosed ||
      instance.topology?.isDestroyed?.()
  );
}

function getOrCreateClient() {
  if (!uri) {
    throw new Error('Invalid/Missing environment variable: "MONGODB_URI"');
  }
  if (isClientUnusable(global._mongoClient)) {
    global._mongoClient = null;
    global._mongoClientPromise = null;
  }
  if (!global._mongoClient) {
    const instance = new MongoClient(uri, options);
    instance.on("topologyClosed", () => resetClientState(instance));
    global._mongoClient = instance;
  }
  return global._mongoClient;
}

function ensureConnected() {
  const activeClient = getOrCreateClient();
  if (!global._mongoClientPromise) {
    const pending = activeClient.connect().catch((err) => {
      resetClientState(activeClient);
      activeClient.close().catch(() => {});
      throw err;
    });
    // Prevent unhandledRejection crashes on serverless cold-start timeouts.
    pending.catch(() => {});
    global._mongoClientPromise = pending;
  }
  return global._mongoClientPromise;
}

const clientPromise = uri ? ensureConnected() : Promise.reject(new Error('Invalid/Missing environment variable: "MONGODB_URI"'));
clientPromise.catch(() => {});

const client = new Proxy(
  {},
  {
    get(_target, prop) {
      const target = getOrCreateClient();
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }
);

const db = new Proxy(
  {},
  {
    get(_target, prop) {
      const target = getOrCreateClient().db(dbName);
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }
);

export { client, db, clientPromise, ensureConnected };
export default clientPromise;

