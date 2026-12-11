import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]); 
import mongoose from 'mongoose';
import { environment } from './environment.js';

export async function connectDatabase() {
  await mongoose.connect(environment.mongoUri);
  console.log('Connected to MongoDB');
}
