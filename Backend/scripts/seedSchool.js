import { connectDatabase } from '../config/db.js';
import School from '../models/School.js';

await connectDatabase();
const name = process.env.SCHOOL_NAME || 'Coriander School';
const slug = process.env.SCHOOL_SLUG || 'coriander-school';
const school = await School.findOneAndUpdate(
  { slug },
  { $setOnInsert: { name, slug } },
  { new: true, upsert: true, runValidators: true },
);
console.log(`School ready: ${school.name} (${school.slug})`);
process.exit(0);
