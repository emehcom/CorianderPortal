import { connectDatabase } from '../config/db.js';
import School from '../models/School.js';
import User from '../models/User.js';

const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, SCHOOL_SLUG = 'coriander-school' } = process.env;
if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error('ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD must be provided in the environment');
}
if (ADMIN_PASSWORD.length < 14) throw new Error('ADMIN_PASSWORD must be at least 14 characters');

await connectDatabase();
const school = await School.findOne({ slug: SCHOOL_SLUG, status: 'active' });
if (!school) throw new Error(`School "${SCHOOL_SLUG}" was not found; run seed:school first`);

const existing = await User.findOne({ schoolId: school._id, email: ADMIN_EMAIL.toLowerCase() });
if (existing) throw new Error('An account already exists for this school and email');

await User.create({
  schoolId: school._id,
  fullName: ADMIN_NAME,
  email: ADMIN_EMAIL,
  password: ADMIN_PASSWORD,
  role: 'admin',
});
console.log('Administrator account created');
process.exit(0);
