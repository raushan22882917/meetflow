// Usage: npm run hash-password -- 'your-long-password'
import { randomBytes, scryptSync } from "node:crypto";

const pw = process.argv[2];
if (!pw || pw.length < 12) {
  console.error("Give a password of at least 12 characters: npm run hash-password -- 'your password'");
  process.exit(1);
}
const salt = randomBytes(16);
console.log(`scrypt:${salt.toString("base64")}:${scryptSync(pw, salt, 64).toString("base64")}`);
