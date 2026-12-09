import mongoose from 'mongoose';
import './User.js';
import './Session.js';
import { Payment } from './Domain.js';
import './Communication.js';
import './Integration.js';

async function migratePaymentApplicationIndex() {
  let indexes;
  try {
    indexes = await Payment.collection.indexes();
  } catch (error) {
    if (error.code === 26) return;
    throw error;
  }

  const legacyIndex = indexes.find((index) =>
    Object.keys(index.key).length === 1 &&
    index.key.application === 1 &&
    !index.unique &&
    !index.partialFilterExpression
  );
  if (!legacyIndex) return;

  const [duplicate] = await Payment.collection.aggregate([
    { $group: { _id: '$application', count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $limit: 1 }
  ]).toArray();
  if (duplicate) {
    throw new Error('Cannot enforce one payment per application: duplicate payment records need manual review.');
  }

  try {
    await Payment.collection.dropIndex(legacyIndex.name);
  } catch (error) {
    if (error.code !== 27) throw error;
  }
}

export async function ensureIndexes() {
  await migratePaymentApplicationIndex();
  await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));
}
