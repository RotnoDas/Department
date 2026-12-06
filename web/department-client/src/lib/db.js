import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
if (!uri) {
  throw new Error('Invalid/Missing environment variable: "MONGODB_URI"');
}

const options = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 8000,
};

let client;
let clientPromise;

if (!global._mongoClient) {
  global._mongoClient = new MongoClient(uri, options);
  global._mongoClientPromise = global._mongoClient.connect();
}

client = global._mongoClient;
clientPromise = global._mongoClientPromise;

const db = client.db(process.env.DB_NAME || "department_db");

export { client, db, clientPromise };
export default clientPromise;

