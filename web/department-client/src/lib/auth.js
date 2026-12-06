import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { db, client } from "./db";

const resolveAuthBaseUrl = () => {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
};

const trustedOrigins = Array.from(
  new Set([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
    ...(process.env.NEXT_PUBLIC_APP_URL ? [process.env.NEXT_PUBLIC_APP_URL] : []),
    ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
    ...(process.env.VERCEL_BRANCH_URL ? [`https://${process.env.VERCEL_BRANCH_URL}`] : []),
    ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
      : []),
    ...(process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean)
      : []),
    "https://department-*.vercel.app",
  ])
);

export const auth = betterAuth({
  baseURL: resolveAuthBaseUrl(),
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: mongodbAdapter(db, {
    client,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "student", required: false },
      status: { type: "string", defaultValue: "pending", required: false },
      studentId: { type: "string", required: false },
      phone: { type: "string", required: false },
      batch: { type: "string", required: false },
      semester: { type: "string", required: false },
      session: { type: "string", required: false },
      bloodGroup: { type: "string", required: false },
      address: { type: "string", required: false },
      teacherId: { type: "string", required: false },
      designation: { type: "string", required: false },
      specialization: { type: "string", required: false },
      officeRoom: { type: "string", required: false },
      joiningDate: { type: "string", required: false },
    },
  },
  plugins: [
    jwt({
      jwt: {
        definePayload: (session) => {
          const u = session.user || {};
          return {
            id: u.id,
            email: u.email,
            role: u.role || "student",
            name: u.name || "",
            studentId: u.studentId || "",
            batch: u.batch || "",
            semester: u.semester || "",
            status: u.status || "approved",
          };
        },
      },
    }),
  ],
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const cleanEmail = String(user.email || "").toLowerCase().trim();
          const adminAllowlist = String(process.env.ADMIN_EMAILS || "admin@cse.edu")
            .split(",")
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean);

          let role = "student";
          if (adminAllowlist.includes(cleanEmail)) {
            role = "admin";
          } else if (
            cleanEmail.endsWith("@teacher.cse.edu") ||
            (cleanEmail.endsWith("@cse.edu") && !cleanEmail.includes("student") && !cleanEmail.includes("admin"))
          ) {
            role = "teacher";
          }

          const status = role === "admin" ? "approved" : "pending";

          // Never trust client-supplied role or approval status during self-service sign-up.
          return {
            data: {
              ...user,
              email: cleanEmail,
              role,
              status,
            },
          };
        },
        after: async (user) => {
          try {
            const role = user.role || "student";
            const now = new Date();
            const userId = (user.id || user._id)?.toString();

            if (role === "student") {
              const studentsCollection = db.collection("students");
              await studentsCollection.updateOne(
                { email: user.email },
                {
                  $set: {
                    userId,
                    name: user.name,
                    email: user.email,
                    studentId: user.studentId || "",
                    batch: user.batch ? (isNaN(Number(user.batch)) ? user.batch : Number(user.batch)) : "",
                    semester: user.semester || "",
                    session: user.session || "",
                    phone: user.phone || "",
                    bloodGroup: user.bloodGroup || "",
                    address: user.address || "",
                    cgpa: 0.0,
                    status: user.status || "pending",
                    updatedAt: now,
                  },
                  $setOnInsert: {
                    createdAt: now,
                  },
                },
                { upsert: true }
              );
            } else if (role === "teacher") {
              const teachersCollection = db.collection("teachers");
              await teachersCollection.updateOne(
                { email: user.email },
                {
                  $set: {
                    userId,
                    name: user.name,
                    email: user.email,
                    teacherId: user.teacherId || "",
                    phone: user.phone || "",
                    designation: user.designation || "",
                    specialization: user.specialization || "",
                    officeRoom: user.officeRoom || "",
                    joiningDate: user.joiningDate || "",
                    status: user.status || "pending",
                    updatedAt: now,
                  },
                  $setOnInsert: {
                    createdAt: now,
                  },
                },
                { upsert: true }
              );
            } else if (role === "admin") {
              const adminsCollection = db.collection("admins");
              await adminsCollection.updateOne(
                { email: user.email },
                {
                  $set: {
                    userId,
                    name: user.name,
                    email: user.email,
                    role: "admin",
                    status: "approved",
                    updatedAt: now,
                  },
                  $setOnInsert: {
                    createdAt: now,
                  },
                },
                { upsert: true }
              );
            }
          } catch (hookError) {
            console.error("Error saving user to role collection in MongoDB:", hookError);
          }
        },
      },
    },
  },
});

