import { connectDatabase } from './config/db.js';
import { environment } from './config/environment.js';
import app from './app.js';

await connectDatabase();
app.listen(environment.port, () => {
  console.log(`Coriander School API listening on port ${environment.port}`);
});
